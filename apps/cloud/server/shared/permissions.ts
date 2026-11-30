// What each role may do on an account. DB-free so the Cloud dashboard imports
// the same matrix (cloud-server/permissions) to hide what the server refuses.

export type Role = "owner" | "admin" | "member";

export type Action =
  | "bucket.manage"
  | "apiKey.manage"
  | "member.manage"
  | "billing";

const ALLOWED: Record<Role, readonly Action[]> = {
  owner: ["bucket.manage", "apiKey.manage", "member.manage", "billing"],
  admin: ["bucket.manage", "apiKey.manage", "member.manage"],
  member: [],
};

export function can(role: Role, action: Action): boolean {
  return ALLOWED[role]?.includes(action) ?? false;
}
