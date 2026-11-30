// The Worker's deployment settings: the only module that reads process.env.
// Vars and secrets from wrangler.jsonc reach process.env before any module
// runs (nodejs_compat), so everything here is read once, at import.

const env = process.env;

/** The customer dashboard (app.openinary.dev): CORS, sign-in, links in emails and 402s. */
export const DASHBOARD_ORIGIN = env.CORS_ORIGIN ?? "";

/** The admin panel, which shares this auth server with the dashboard. */
export const ADMIN_ORIGIN = env.ADMIN_ORIGIN ?? "";

/** This Worker's own public URL (better-auth's baseURL). */
export const AUTH_URL = env.BETTER_AUTH_URL ?? "";

/**
 * A deployed Worker (cdn.openinary.dev, preprod-cdn.openinary.dev) rather than
 * `wrangler dev`. Decided by the host because `wrangler dev` loads the same
 * vars block as production, so no var or secret tells them apart.
 */
export const isProduction = (() => {
  try {
    return new URL(AUTH_URL || "http://localhost").hostname.endsWith(".openinary.dev");
  } catch {
    return false;
  }
})();

/**
 * Keys sessions, upload tokens and the external buckets' sealed secrets
 * (shared/bucket-secrets.ts): rotating it disconnects every external bucket.
 */
export const AUTH_SECRET = env.BETTER_AUTH_SECRET;

/**
 * Public alpha switch. A deploy ships closed to unknown emails unless
 * ALLOW_PUBLIC_SIGNUP=true (a var in wrangler.jsonc), so opening or
 * re-closing signups is a deploy, not a code change. Local dev is always open.
 */
export const signUpClosed = isProduction && env.ALLOW_PUBLIC_SIGNUP !== "true";

/** Preprod shares the .openinary.dev cookie domain with prod, so it needs its own prefix. */
export const AUTH_COOKIE_PREFIX = env.AUTH_COOKIE_PREFIX || undefined;

export const GOOGLE_OAUTH = env.GOOGLE_CLIENT_ID
  ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET || "" }
  : undefined;
export const GITHUB_OAUTH = env.GITHUB_CLIENT_ID
  ? { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET || "" }
  : undefined;

/** Unset turns the captcha plugin off (local dev). */
export const TURNSTILE_SECRET_KEY = env.TURNSTILE_SECRET_KEY;

/** Cloudflare Email Sending. Without a token, sendEmail logs the mail instead (local dev). */
export const EMAIL = env.CLOUDFLARE_EMAIL_TOKEN
  ? { accountId: env.CLOUDFLARE_ACCOUNT_ID ?? "", token: env.CLOUDFLARE_EMAIL_TOKEN }
  : undefined;

/** Write-only phc_ key, a var in wrangler.jsonc (so `wrangler dev` has it too). */
export const POSTHOG_PROJECT_TOKEN = env.POSTHOG_PROJECT_TOKEN;
/** EU region, to match the project the events and logs are read in. */
export const POSTHOG_HOST = "https://eu.i.posthog.com";

export const ATTIO_API_KEY = env.ATTIO_API_KEY;
export const LOOPS_API_KEY = env.LOOPS_API_KEY;
export const TELEGRAM = env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
  ? { token: env.TELEGRAM_BOT_TOKEN, chat: env.TELEGRAM_CHAT_ID }
  : undefined;

/** The public docs (the old docs.openinary.dev host only redirects here). */
export const DOCS_URL = "https://openinary.dev/docs";

/**
 * The MCP server's resource identifier: every OAuth access token it accepts
 * is audience-bound to exactly this URL (see worker/mcp/).
 */
export const MCP_RESOURCE = `${AUTH_URL}/mcp`;

/** The MCP OAuth scope that grants media access. */
export const MCP_SCOPE = "media";

/** Origins allowed to call /api/* with credentials. */
export const DASHBOARD_ORIGINS = [DASHBOARD_ORIGIN, ADMIN_ORIGIN].filter(Boolean);

/** Dashboard pages the server links to. The routes themselves live in apps/cloud/web. */
export const dashboardUrl = {
  /** Where a customer manages their plan. */
  planSettings: `${DASHBOARD_ORIGIN}/?settings=plan`,
  getStarted: `${DASHBOARD_ORIGIN}/get-started`,
  apiKeys: `${DASHBOARD_ORIGIN}/settings/api-keys`,
  oauthConsent: `${DASHBOARD_ORIGIN}/oauth/consent`,
  invitation: (id: string) => `${DASHBOARD_ORIGIN}/invite/${id}`,
};

/** Where a customer manages their plan; undefined without a dashboard to send them to. */
export const planSettingsUrl = DASHBOARD_ORIGIN ? dashboardUrl.planSettings : undefined;

/** Presigned upload tokens (POST /upload/sign and the MCP tool), in seconds. */
export const UPLOAD_SIGN_DEFAULT_EXPIRES_IN = 300;
export const UPLOAD_SIGN_MAX_EXPIRES_IN = 3600;

/**
 * The single account allowed into the admin panel: a Worker secret, because
 * this repo is public and that id is the only thing standing between a
 * signed-in customer and the admin surface. Unset refuses everyone.
 */
export const ADMIN_USER_ID = env.ADMIN_USER_ID ?? "";

export function isAdmin(userId: string | undefined): boolean {
  return ADMIN_USER_ID !== "" && userId === ADMIN_USER_ID;
}

/**
 * Teams rollout gate (wrangler.jsonc vars). Off: the team router refuses and
 * the dashboard hides the Team tab. TEAMS_ALLOWLIST, a comma-separated list
 * of user ids, narrows it to a beta; empty means everyone.
 */
const TEAMS_ENABLED = env.TEAMS_ENABLED === "true";
const TEAMS_ALLOWLIST = (env.TEAMS_ALLOWLIST ?? "")
  .split(",")
  .map((id: string) => id.trim())
  .filter(Boolean);

export function teamsEnabledFor(userId: string | undefined): boolean {
  if (!TEAMS_ENABLED || !userId) return false;
  return TEAMS_ALLOWLIST.length === 0 || TEAMS_ALLOWLIST.includes(userId);
}
