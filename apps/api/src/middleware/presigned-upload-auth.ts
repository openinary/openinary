import { Context, Next } from "hono";
import { AuthVariables, authenticateRequest, rateLimitedResponse } from "./auth";
import { logger, serializeError } from "@openinary/core";
import { verifyUploadSignature } from "../utils/signature";

/**
 * What a presigned upload signs besides its expiry: the folder, and for a
 * connected bucket its URL prefix, so a signature minted on one bucket can't
 * upload to another. The default bucket signs the folder alone, as before.
 */
export const signedScope = (urlPrefix: string, folder: string) =>
  urlPrefix ? `${urlPrefix}|${folder}` : folder;

/** The connected bucket a URL prefix ("/b/{id}") names, null for the default bucket. */
const bucketOfPrefix = (urlPrefix: string) =>
  urlPrefix.startsWith("/b/") ? urlPrefix.slice(3) : null;

/**
 * The signature POST /upload/sign hands out. A connected bucket's names the
 * bucket ("b.{id}.{hmac}"), so an upload posted to the root /upload (where
 * uploaders send it) still reaches the bucket it was minted for. The default
 * bucket's stays a bare hmac, as before.
 */
export const presignedSignature = (urlPrefix: string, hmac: string) => {
  const bucketId = bucketOfPrefix(urlPrefix);
  return bucketId ? `b.${bucketId}.${hmac}` : hmac;
};

/** Hands a presigned upload to the bucket its signature names; null when there is none. */
export type ForwardPresigned = (
  bucketId: string,
  form: FormData,
  c: Context,
) => Promise<Response | null>;

/**
 * Lets POST /upload authenticate with an API key or session as usual, or with
 * a short-lived signature from POST /upload/sign. The signature is scoped to
 * one bucket and one `folder` and expires, so it is safe to hand to an
 * untrusted browser. `forward` (the default bucket only) passes on an upload
 * whose signature names a connected bucket.
 */
export const presignedOrApiKeyAuth =
  (apiSecret: string | undefined, urlPrefix = "", forward?: ForwardPresigned) =>
  async (c: Context<AuthVariables>, next: Next) => {
    const authenticated = await authenticateRequest(c);
    // A banned or locked-out account's key is refused, not retried as a signature.
    if (authenticated instanceof Response) return authenticated;
    if (authenticated) {
      await next();
      return;
    }

    if (apiSecret) {
      try {
        const formData = await c.req.formData();
        const signature = formData.get("signature");
        const expiresRaw = formData.get("expires");
        const folder = (formData.get("folder") as string | null) ?? "";

        if (typeof signature === "string" && typeof expiresRaw === "string") {
          const expires = Number(expiresRaw);
          const named = signature.match(/^b\.([^.]+)\.(.+)$/);
          const ownBucket = bucketOfPrefix(urlPrefix);

          // Minted for another bucket: forwarded from the root, refused elsewhere.
          if (named && named[1] !== ownBucket) {
            const forwarded = !ownBucket && forward ? await forward(named[1], formData, c) : null;
            if (forwarded) return forwarded;
          } else if (
            verifyUploadSignature(
              named ? named[2] : signature,
              signedScope(urlPrefix, folder),
              expires,
              apiSecret,
            )
          ) {
            if (Math.floor(Date.now() / 1000) > expires) {
              return c.json(
                { success: false, error: "Presigned upload URL has expired" },
                401,
              );
            }

            c.set("user", null);
            c.set("apiKey", null);
            await next();
            return;
          }
        }
      } catch (error) {
        logger.error(
          { error: serializeError(error) },
          "Error verifying presigned upload signature",
        );
      }
    }

    // A key over its rate limit, and no valid signature either: 429, not 401.
    return rateLimitedResponse(c) ?? c.json(
      {
        error: "Authentication required",
        message:
          "Please provide a valid API key (Authorization: Bearer <key>), valid session cookie, or a presigned upload signature",
      },
      401,
    );
  };
