/**
 * Who may do what on a self-hosted instance. Browser-safe (no Node imports):
 * the API enforces it and the dashboard reads it to hide what a role can't do.
 *
 * Same shape as Cloud's `can(role, action)`, with the roles a single instance
 * needs: there is no owner or billing, and a read-only `viewer` replaces it.
 */
export const ROLES = ["admin", "member", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export type Action =
  /** Browse files, folders, stats, the queue and the delivery log; download. */
  | "media:read"
  /** Upload, create folders, rename, move, delete, invalidate, clear cache. */
  | "media:write"
  /** Retry, cancel and delete video jobs. */
  | "queue:manage"
  /** Create, rename and delete one's own API keys. */
  | "apiKeys:manage"
  /** Instance-wide settings, such as the workspace name and logo. */
  | "settings:manage"
  /** List users, change roles, ban, remove and add users. */
  | "users:manage";

const VIEWER: readonly Action[] = ["media:read"];
const MEMBER: readonly Action[] = [...VIEWER, "media:write", "queue:manage", "apiKeys:manage"];
const ADMIN: readonly Action[] = [...MEMBER, "settings:manage", "users:manage"];

const MATRIX: Record<Role, ReadonlySet<Action>> = {
  viewer: new Set(VIEWER),
  member: new Set(MEMBER),
  admin: new Set(ADMIN),
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/**
 * Whether `role` may perform `action`. Anything that isn't a known role
 * (null, a typo, a role from a newer release) gets nothing.
 */
export function can(role: unknown, action: Action): boolean {
  return isRole(role) && MATRIX[role].has(action);
}

/** What a request needs, from its method: reads are reads, the rest writes. */
export function mediaActionFor(method: string): Action {
  const m = method.toUpperCase();
  return m === "GET" || m === "HEAD" || m === "OPTIONS" ? "media:read" : "media:write";
}

/**
 * The instance's owner: its oldest admin (the account /setup made, unless it
 * was demoted). Shown as "Owner" next to Cloud's roles and protected from
 * other admins (auth.ts); it grants nothing can() doesn't already.
 */
export function ownerIdOf(
  users: readonly { id: string; role?: unknown; createdAt: Date | string | number }[],
): string | undefined {
  let owner: (typeof users)[number] | undefined;
  for (const u of users)
    if (u.role === "admin" && (!owner || new Date(u.createdAt).getTime() < new Date(owner.createdAt).getTime()))
      owner = u;
  return owner?.id;
}

/** Codes Openinary's own refusals carry, for clients to tell the cases apart. */
export const AUTH_ERROR = {
  BANNED_USER: "BANNED_USER",
  ACCESS_REVOKED: "ACCESS_REVOKED",
  FORBIDDEN_ROLE: "FORBIDDEN_ROLE",
  USER_NOT_FOUND: "USER_NOT_FOUND",
  PASSWORD_LOGIN_DISABLED: "PASSWORD_LOGIN_DISABLED",
  SIGN_UP_CLOSED: "SIGN_UP_CLOSED",
  IMPERSONATION_DISABLED: "IMPERSONATION_DISABLED",
  CANNOT_CHANGE_OWN_ROLE: "CANNOT_CHANGE_OWN_ROLE",
  DOMAIN_NOT_ALLOWED: "DOMAIN_NOT_ALLOWED",
  EMAIL_NOT_VERIFIED: "EMAIL_NOT_VERIFIED",
  OWNER_PROTECTED: "OWNER_PROTECTED",
} as const;
export type AuthErrorCode = keyof typeof AUTH_ERROR;
