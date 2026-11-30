// A customer's S3-compatible bucket behind the slice of the R2Bucket API that
// r2-storage.ts uses (head, get, put, delete, list). routed-bucket.ts puts it
// in front of one tenant's originals. Free of Worker globals: the routers
// (type-checked by the dashboards) reach it through lib/external-bucket.ts.

import { AwsClient } from "aws4fetch";
import type { ExternalConnection } from "../shared/external-connection.js";

export type { ExternalConnection };


type Listed = { key: string; size: number; uploaded: Date; etag: string };

const xmlDecode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&");

// Every <name>…</name> body, first to last, without building a RegExp from
// the tag name.
export function allBlocks(xml: string, name: string): string[] {
  const open = `<${name}>`;
  const close = `</${name}>`;
  const out: string[] = [];
  let from = 0;
  for (;;) {
    const start = xml.indexOf(open, from);
    if (start < 0) return out;
    const end = xml.indexOf(close, start + open.length);
    if (end < 0) return out;
    out.push(xml.slice(start + open.length, end));
    from = end + close.length;
  }
}

export const tag = (xml: string, name: string): string | undefined => allBlocks(xml, name)[0];

/** Path-style URL of a key, each segment encoded the way S3 signs it. */
const keyPath = (key: string) => key.split("/").map(encodeURIComponent).join("/");

function rangeHeader(range: unknown): string | null {
  if (!range) return null;
  if (range instanceof Headers) return range.get("Range");
  const r = range as { offset?: number; length?: number; suffix?: number };
  if (r.suffix !== undefined) return `bytes=-${r.suffix}`;
  const start = r.offset ?? 0;
  return r.length !== undefined ? `bytes=${start}-${start + r.length - 1}` : `bytes=${start}-`;
}

/**
 * Throws the provider's answer: callers surface it on connect, and a broken
 * bucket at serve time is a 5xx, never a silent empty listing.
 */
async function check(res: Response, what: string): Promise<Response> {
  if (res.ok) return res;
  const body = await res.text().catch(() => "");
  const code = tag(body, "Code") ?? `HTTP ${res.status}`;
  const message = tag(body, "Message");
  throw new Error(`${what}: ${code}${message ? ` (${xmlDecode(message)})` : ""}`);
}

export class S3Bucket {
  private aws: AwsClient;
  private base: string;
  /** Streams this bucket handed out, so a put of one becomes a server-side copy. */
  private sources = new WeakMap<object, string>();

  constructor(private conn: ExternalConnection) {
    this.aws = new AwsClient({
      accessKeyId: conn.accessKeyId,
      secretAccessKey: conn.secretAccessKey,
      service: "s3",
      region: conn.region,
    });
    this.base = `${conn.endpoint}/${encodeURIComponent(conn.bucketName)}`;
  }

  private url(key: string) {
    return `${this.base}/${keyPath(key)}`;
  }

  private object(key: string, res: Response, body?: ReadableStream | null) {
    const contentRange = res.headers.get("Content-Range");
    const size = contentRange
      ? Number(contentRange.split("/")[1])
      : Number(res.headers.get("Content-Length") ?? 0);
    const etag = res.headers.get("ETag") ?? "";
    const contentType = res.headers.get("Content-Type") ?? undefined;
    const customMetadata: Record<string, string> = {};
    res.headers.forEach((value, name) => {
      if (name.startsWith("x-amz-meta-")) customMetadata[name.slice(11)] = value;
    });
    if (body) this.sources.set(body, key);
    return {
      key,
      size,
      etag: etag.replace(/"/g, ""),
      httpEtag: etag,
      uploaded: new Date(res.headers.get("Last-Modified") ?? Date.now()),
      httpMetadata: { contentType },
      customMetadata,
      body,
      writeHttpMetadata(headers: Headers) {
        if (contentType) headers.set("Content-Type", contentType);
      },
    };
  }

  async head(key: string) {
    const res = await this.aws.fetch(this.url(key), { method: "HEAD" });
    if (res.status === 404) return null;
    await check(res, "HEAD");
    return this.object(key, res);
  }

  async get(key: string, options?: { range?: unknown }) {
    const range = rangeHeader(options?.range);
    const res = await this.aws.fetch(this.url(key), {
      headers: range ? { Range: range } : {},
    });
    if (res.status === 404) return null;
    await check(res, "GET");
    return this.object(key, res, res.body);
  }

  async put(
    key: string,
    value: ReadableStream | ArrayBuffer | Blob | string | null,
    options?: { httpMetadata?: { contentType?: string }; customMetadata?: Record<string, string> },
  ) {
    const headers: Record<string, string> = {};
    const contentType = options?.httpMetadata?.contentType;
    if (contentType) headers["Content-Type"] = contentType;
    for (const [name, v] of Object.entries(options?.customMetadata ?? {})) {
      headers[`x-amz-meta-${name}`] = v;
    }
    const source = value && typeof value === "object" ? this.sources.get(value) : undefined;
    if (source !== undefined) {
      // A body read from this same bucket: copy server-side, bytes never move.
      await (value as ReadableStream).cancel().catch(() => {});
      headers["x-amz-copy-source"] = `/${encodeURIComponent(this.conn.bucketName)}/${keyPath(source)}`;
      await check(await this.aws.fetch(this.url(key), { method: "PUT", headers }), "COPY");
      return;
    }
    // S3 needs a length up front; a Blob or buffer carries one. A bare stream
    // of unknown length is read whole first (only folder markers and small
    // bodies reach here: uploads pass the File itself).
    const body =
      value instanceof ReadableStream ? await new Response(value).arrayBuffer() : (value ?? "");
    await check(await this.aws.fetch(this.url(key), { method: "PUT", headers, body }), "PUT");
  }

  async delete(keys: string | string[]) {
    // One request per key: the batch API needs a Content-MD5 not every
    // provider accepts in its place. ponytail: sequential batches of 10,
    // DeleteObjects if folder deletes in huge external buckets get slow.
    const list = Array.isArray(keys) ? keys : [keys];
    for (let i = 0; i < list.length; i += 10) {
      await Promise.all(
        list.slice(i, i + 10).map(async (key) => {
          const res = await this.aws.fetch(this.url(key), { method: "DELETE" });
          if (res.status !== 404) await check(res, "DELETE");
        }),
      );
    }
  }

  async list(options: { prefix?: string; delimiter?: string; cursor?: string; limit?: number } = {}) {
    const params = new URLSearchParams({ "list-type": "2" });
    if (options.prefix) params.set("prefix", options.prefix);
    if (options.delimiter) params.set("delimiter", options.delimiter);
    if (options.cursor) params.set("continuation-token", options.cursor);
    params.set("max-keys", String(Math.min(options.limit ?? 1000, 1000)));
    const res = await check(await this.aws.fetch(`${this.base}?${params}`), "LIST");
    const xml = await res.text();
    const objects: Listed[] = allBlocks(xml, "Contents").map((block) => ({
      key: xmlDecode(tag(block, "Key") ?? ""),
      size: Number(tag(block, "Size") ?? 0),
      uploaded: new Date(tag(block, "LastModified") ?? 0),
      etag: (tag(block, "ETag") ?? "").replace(/&quot;|"/g, ""),
    }));
    const delimitedPrefixes = allBlocks(xml, "CommonPrefixes").map((b) => xmlDecode(tag(b, "Prefix") ?? ""));
    const truncated = tag(xml, "IsTruncated") === "true";
    const next = tag(xml, "NextContinuationToken");
    return {
      objects,
      delimitedPrefixes,
      truncated,
      cursor: truncated && next ? xmlDecode(next) : undefined,
    };
  }
}
