// What each role may do on an account. DB-free so the Cloud dashboard imports
// the same matrix (cloud-server/permissions) to hide what the server refuses.
//
// The same four roles as a self-hosted instance (packages/shared/permissions):
// owner (the account itself, billing), admin (people, buckets, keys), member
// (media), viewer (browse and copy links only).

export const ROLES = ["owner", "admin", "member", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export type Action =
  | "media.write"
  | "bucket.manage"
  | "apiKey.manage"
  | "member.manage"
  | "billing"
  /** Settings > AI & MCP: the workspace switches, and disconnecting someone else's agent. */
  | "agent.manage";

const MEMBER: readonly Action[] = ["media.write"];
const ADMIN: readonly Action[] = [...MEMBER, "bucket.manage", "apiKey.manage", "member.manage", "agent.manage"];

const ALLOWED: Record<Role, readonly Action[]> = {
  owner: [...ADMIN, "billing"],
  admin: ADMIN,
  member: MEMBER,
  viewer: [],
};

export function can(role: Role, action: Action): boolean {
  return ALLOWED[role]?.includes(action) ?? false;
}

/** Reads count as reads whatever the role; anything else writes media. */
export function isWriteMethod(method: string): boolean {
  const m = method.toUpperCase();
  return m !== "GET" && m !== "HEAD" && m !== "OPTIONS";
}
