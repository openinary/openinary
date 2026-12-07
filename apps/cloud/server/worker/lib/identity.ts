// Who a request acts for, from whichever credential it carries: a dashboard
// session, an API key, or an MCP agent's OAuth token. Every transport (the
// media routes, oRPC, /mcp) resolves through here, so they can't disagree
// about the account, the role or whose details reach Autumn.

import type { CustomerData } from "../../shared/autumn.js";
import type { McpClaims } from "../mcp/token.js";
import { type Account, resolveAccount } from "./account.js";
import { auth } from "./auth.js";
import { bucketIdOf } from "./bucket.js";

export type Identity = Account & {
  /**
   * Name and email for Autumn's customer record, which belongs to the account
   * owner: inside someone else's account a member's details are left out so
   * they can never overwrite the owner's. Empty for keys and agents too: the
   * account was long since created in Autumn by the time it could mint either.
   */
  customerData: CustomerData;
};

type Session = {
  user: { id: string; name: string; email: string };
  session: { activeOrganizationId?: string | null };
};

export async function identityOfSession(session: Session): Promise<Identity> {
  const account = await resolveAccount(session);
  return {
    ...account,
    customerData: account.memberId
      ? {}
      : { name: session.user.name, email: session.user.email },
  };
}

/** An agent acts as the person who approved it, on the account they approved it for. */
export async function identityOfMcp(claims: McpClaims): Promise<Identity> {
  const account = await resolveAccount({
    user: { id: claims.sub },
    session: { activeOrganizationId: claims.org },
  });
  return { ...account, customerData: {} };
}

/**
 * An API key may arrive as `x-api-key` (the dashboard's own convention) or as
 * `Authorization: Bearer` - the latter is what @openinary/upload-token's
 * signUpload() sends, and it's the shape a self-hosted instance accepts, so
 * supporting both is what lets one integration target either deployment.
 */
export function apiKeyFrom(headers: Headers): string | null {
  const header = headers.get("x-api-key");
  if (header) return header;
  const bearer = headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  return bearer || null;
}

/** Cheap shape check, so API keys (oik_...) never reach JWT verification. */
const looksLikeJwt = (token: string) => /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token);

/**
 * The caller of a media request, or null when unauthenticated.
 *
 * The key path deliberately does NOT go through getSession(): better-auth only
 * turns an API key into a session when the plugin's `enableSessionForAPIKeys`
 * is on, and turning that on globally would let a media key act as a full
 * dashboard session on every oRPC procedure too - deleting buckets, minting
 * further keys. verifyApiKey gives us the owner directly, so the key stays
 * scoped to the media routes. A key acts as a member: media, nothing else.
 */
export async function identify(request: Request): Promise<Identity | null> {
  const key = apiKeyFrom(request.headers);
  if (key && looksLikeJwt(key)) {
    const { verifyMcpRequest } = await import("../mcp/token.js");
    const verified = await verifyMcpRequest(request);
    if (!("claims" in verified)) return null;
    const identity = await identityOfMcp(verified.claims);
    // An agent's token on a media route obeys Settings > AI & MCP like /mcp does.
    const [{ mayCall, policyOf }, { toolForRequest }] = await Promise.all([
      import("../mcp/policy.js"),
      import("../../shared/mcp-tools.js"),
    ]);
    const tool = toolForRequest(request.method, new URL(request.url).pathname);
    return mayCall(await policyOf(identity.accountId), tool) ? identity : null;
  }
  if (key) {
    const { valid, key: verified } = await auth.api.verifyApiKey({ body: { key } });
    if (!valid || !verified?.referenceId) return null;
    return {
      accountId: verified.referenceId,
      role: "member",
      keyBucketId: bucketIdOf(verified.metadata),
      customerData: {},
    };
  }
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user ? identityOfSession(session) : null;
}
