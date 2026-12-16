import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  CopyObjectCommand,
} from "@aws-sdk/client-s3";
import https from "https";
import type { Readable } from "stream";
import { StorageConfig, StorageClientOptions } from "../../types";

/** What the wrapper needs of the SDK client; tests pass a fake. */
export type S3Sender = Pick<S3Client, "send">;

export class S3ClientWrapper {
  private s3Client: S3Sender;
  private config: StorageConfig;

  constructor(config: StorageConfig, clientOptions: StorageClientOptions = {}, client?: S3Sender) {
    this.config = config;
    if (client) {
      this.s3Client = client;
      return;
    }

    // Configure HTTP handler with socket settings (caller resolves these,
    // e.g. from environment variables in self-hosted mode)
    const maxSockets = clientOptions.maxSockets ?? 50;
    const connectionTimeout = clientOptions.connectionTimeout ?? 0;
    const requestTimeout = clientOptions.requestTimeout ?? 0;
    const socketTimeout = clientOptions.socketTimeout ?? 0;

    const clientConfig = {
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      ...(config.endpoint && {
        endpoint: config.endpoint,
        forcePathStyle: true, // Required for most S3-compatible providers
      }),
      requestHandler: {
        httpsAgent: new https.Agent({
          keepAlive: true,
          maxSockets,
          ...(clientOptions.lookup && { lookup: clientOptions.lookup }),
        }),
        ...(connectionTimeout > 0 && { connectionTimeout }),
        ...(requestTimeout > 0 && { requestTimeout }),
        ...(socketTimeout > 0 && { socketTimeout }),
      },
    };

    this.s3Client = new S3Client(clientConfig);
  }

  async objectExists(key: string): Promise<boolean> {
    try {
      await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.config.bucketName,
          Key: key,
        }),
      );
      return true;
    } catch (error: any) {
      // Only a real 404 means the object is absent. Anything else
      // (network timeout, throttling, TLS reset during cold start) must
      // not masquerade as "not found": callers cache that verdict for
      // 30s per instance, turning one transient hiccup into a sticky
      // "File not found" 404 for an object that exists.
      if (error?.$metadata?.httpStatusCode === 404 || error?.name === "NotFound") {
        return false;
      }
      throw error;
    }
  }

  async downloadObject(key: string): Promise<Buffer> {
    const response = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: this.config.bucketName,
        Key: key,
      }),
    );

    if (!response.Body) {
      throw new Error("File not found");
    }

    const chunks: Uint8Array[] = [];
    const reader = response.Body.transformToWebStream().getReader();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }

    return Buffer.concat(chunks);
  }

  /**
   * Downloads an object as a stream, without buffering it in memory.
   * Used to serve large files (e.g. original videos) directly to clients.
   */
  /** `range` is a single "bytes=a-b" header value, passed through to S3. */
  async downloadObjectStream(key: string, range?: string): Promise<{
    stream: ReadableStream<Uint8Array>;
    contentLength?: number;
    contentType?: string;
    /** Set when S3 answered the range with part of the object (206). */
    contentRange?: string;
    /** The range starts past the end of the object (416). */
    unsatisfiable?: true;
  }> {
    let response;
    try {
      response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: this.config.bucketName,
          Key: key,
          Range: range,
        }),
      );
    } catch (error) {
      if (range && (error as { name?: string }).name === "InvalidRange") {
        return { stream: new ReadableStream(), unsatisfiable: true };
      }
      throw error;
    }

    if (!response.Body) {
      throw new Error("File not found");
    }

    return {
      stream: response.Body.transformToWebStream() as ReadableStream<Uint8Array>,
      contentLength: response.ContentLength,
      contentType: response.ContentType,
      contentRange: response.ContentRange,
    };
  }

  async listObjects(
    prefix?: string,
    maxKeys?: number,
  ): Promise<{ key: string; size?: number; lastModified?: Date }[]> {
    const results: { key: string; size?: number; lastModified?: Date }[] = [];
    let continuationToken: string | undefined;

    do {
      const response = await this.s3Client.send(
        new ListObjectsV2Command({
          Bucket: this.config.bucketName,
          Prefix: prefix,
          MaxKeys: maxKeys,
          ContinuationToken: continuationToken,
        }),
      );

      if (response.Contents) {
        for (const object of response.Contents) {
          if (object.Key) {
            results.push({
              key: object.Key,
              size: object.Size,
              lastModified: object.LastModified,
            });
          }
        }
      }

      continuationToken =
        response.IsTruncated && (!maxKeys || results.length < maxKeys)
          ? response.NextContinuationToken
          : undefined;
    } while (continuationToken);

    return results;
  }

  /**
   * Lists a single page of one directory level using Delimiter: "/"
   * Returns direct child prefixes (CommonPrefixes) and direct child objects
   */
  async listDelimitedPage(
    prefix: string,
    maxKeys = 1000,
    continuationToken?: string,
  ): Promise<{
    prefixes: string[];
    objects: { key: string; size?: number; lastModified?: Date }[];
    isTruncated: boolean;
    nextToken?: string;
  }> {
    const response = await this.s3Client.send(
      new ListObjectsV2Command({
        Bucket: this.config.bucketName,
        Prefix: prefix,
        Delimiter: "/",
        MaxKeys: maxKeys,
        ContinuationToken: continuationToken,
      }),
    );

    const prefixes: string[] = [];
    for (const commonPrefix of response.CommonPrefixes ?? []) {
      if (commonPrefix.Prefix) {
        prefixes.push(commonPrefix.Prefix);
      }
    }

    const objects: { key: string; size?: number; lastModified?: Date }[] = [];
    for (const object of response.Contents ?? []) {
      if (object.Key) {
        objects.push({
          key: object.Key,
          size: object.Size,
          lastModified: object.LastModified,
        });
      }
    }

    return {
      prefixes,
      objects,
      isTruncated: response.IsTruncated ?? false,
      nextToken: response.NextContinuationToken,
    };
  }

  /**
   * Lists one full directory level (all pages) using Delimiter: "/"
   */
  async listDelimited(prefix: string): Promise<{
    prefixes: string[];
    objects: { key: string; size?: number; lastModified?: Date }[];
  }> {
    // Some S3-compatible providers repeat CommonPrefixes across pages
    const prefixes = new Set<string>();
    const objects: { key: string; size?: number; lastModified?: Date }[] = [];
    let continuationToken: string | undefined;

    do {
      const page = await this.listDelimitedPage(
        prefix,
        1000,
        continuationToken,
      );
      for (const p of page.prefixes) {
        prefixes.add(p);
      }
      objects.push(...page.objects);
      continuationToken = page.isTruncated ? page.nextToken : undefined;
    } while (continuationToken);

    return { prefixes: [...prefixes], objects };
  }

  async uploadObject(
    key: string,
    body: Buffer | Readable,
    contentType: string,
    metadata?: Record<string, string>,
    contentLength?: number,
  ): Promise<void> {
    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: this.config.bucketName,
        Key: key,
        Body: body,
        ContentLength: contentLength,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000", // Cache 1 year
        Metadata: metadata,
      }),
    );
  }

  /**
   * Creates a zero-byte object to represent a folder in S3-compatible storage
   */
  async createFolderMarker(key: string): Promise<void> {
    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: this.config.bucketName,
        Key: key,
        Body: "",
        ContentType: "application/x-directory",
      }),
    );
  }

  getPublicUrl(key: string): string {
    if (this.config.publicUrl) {
      return `${this.config.publicUrl}/${key}`;
    }

    if (this.config.endpoint) {
      const endpointUrl = this.config.endpoint.replace(/\/$/, "");
      return `${endpointUrl}/${this.config.bucketName}/${key}`;
    }

    return `https://${this.config.bucketName}.s3.${this.config.region}.amazonaws.com/${key}`;
  }

  async copyObject(sourceKey: string, destKey: string): Promise<void> {
    await this.s3Client.send(
      new CopyObjectCommand({
        Bucket: this.config.bucketName,
        CopySource: `${this.config.bucketName}/${sourceKey
          .split("/")
          .map(encodeURIComponent)
          .join("/")}`,
        Key: destKey,
      }),
    );
  }

  async deleteObject(key: string): Promise<void> {
    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.config.bucketName,
        Key: key,
      }),
    );
  }

  /**
   * Gets object metadata (size, lastModified) without downloading the file
   */
  async getObjectMetadata(
    key: string,
    { throwOnError = false }: { throwOnError?: boolean } = {},
  ): Promise<{
    size: number;
    lastModified: Date;
    metadata?: Record<string, string>;
  } | null> {
    try {
      const response = await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.config.bucketName,
          Key: key,
        }),
      );

      return {
        size: response.ContentLength ?? 0,
        lastModified: response.LastModified ?? new Date(),
        metadata: response.Metadata,
      };
    } catch (error: any) {
      // A missing key is null either way; other failures (auth, network)
      // only look like "missing" when the caller doesn't ask to see them.
      const notFound =
        error?.name === "NotFound" || error?.$metadata?.httpStatusCode === 404;
      if (throwOnError && !notFound) throw error;
      return null;
    }
  }

  /**
   * Deletes multiple objects from the bucket (up to 1000 at once)
   */
  async deleteObjects(keys: string[]): Promise<number> {
    if (keys.length === 0) {
      return 0;
    }

    const batches: string[][] = [];
    for (let i = 0; i < keys.length; i += 1000) {
      batches.push(keys.slice(i, i + 1000));
    }

    let totalDeleted = 0;
    for (const batch of batches) {
      const response = await this.s3Client.send(
        new DeleteObjectsCommand({
          Bucket: this.config.bucketName,
          Delete: {
            Objects: batch.map((key) => ({ Key: key })),
            Quiet: true,
          },
        }),
      );

      // DeleteObjects answers 200 even when some keys failed.
      if (response.Errors?.length) {
        throw new Error(
          `Failed to delete ${response.Errors.length} storage object(s): ${response.Errors.map(
            (e) => `${e.Key}: ${e.Code}`,
          ).join("; ")}`,
        );
      }
      totalDeleted += batch.length;
    }

    return totalDeleted;
  }

  get bucketName(): string {
    return this.config.bucketName;
  }
}
