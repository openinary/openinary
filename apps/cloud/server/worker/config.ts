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

/**
 * Kill switch for agent provisioning (lib/agent-provision.ts): a coding agent
 * opening an unclaimed account over HTTP. Off unless AGENT_PROVISION=true, and
 * always off while signups are closed.
 */
export const AGENT_PROVISION = env.AGENT_PROVISION === "true";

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

/** Arcjet email check on new email signups. Unset turns it off (local dev, self-hosted never has it). */
export const ARCJET_KEY = env.ARCJET_KEY;

/** Cloudflare Email Sending. Without a token, sendEmail logs the mail instead (local dev). */
export const EMAIL = env.CLOUDFLARE_EMAIL_TOKEN
  ? { accountId: env.CLOUDFLARE_ACCOUNT_ID ?? "", token: env.CLOUDFLARE_EMAIL_TOKEN }
  : undefined;

/** Write-only phc_ key, a var in wrangler.jsonc (so `wrangler dev` has it too). */
export const POSTHOG_PROJECT_TOKEN = env.POSTHOG_PROJECT_TOKEN;
/** EU region, to match the project the product events are read in. */
export const POSTHOG_HOST = "https://eu.i.posthog.com";

/**
 * Axiom, the delivery log (worker/axiom.ts). AXIOM_DATASET and AXIOM_URL are
 * vars in wrangler.jsonc; the two tokens are Worker secrets, split by job so
 * the one used on every alarm can only write:
 *   AXIOM_INGEST_TOKEN  API token with ingest on the dataset, nothing else
 *   AXIOM_QUERY_TOKEN   API token with query on the dataset (reconciliation)
 * No dataset or no ingest token: shipping no-ops (local dev, a preprod without
 * its secrets). The reconciliation alerts instead of no-oping when the
 * dataset is set but a token is missing - see lib/reconcile.ts.
 */
export const AXIOM = env.AXIOM_DATASET
  ? {
      dataset: env.AXIOM_DATASET,
      // Queries go to the API host (US by default).
      url: (env.AXIOM_URL || "https://api.axiom.co").replace(/\/+$/, ""),
      // An organization on an edge deployment (EU Central 1 for Openinary)
      // ingests at its edge domain, POST {edge}/v1/ingest/{dataset}. Unset:
      // the legacy POST {url}/v1/datasets/{dataset}/ingest.
      edgeUrl: env.AXIOM_EDGE_URL ? env.AXIOM_EDGE_URL.replace(/\/+$/, "") : null,
      ingestToken: env.AXIOM_INGEST_TOKEN,
      queryToken: env.AXIOM_QUERY_TOKEN,
    }
  : undefined;

export const ATTIO_API_KEY = env.ATTIO_API_KEY;
export const LOOPS_API_KEY = env.LOOPS_API_KEY;
export const TELEGRAM = env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
  ? { token: env.TELEGRAM_BOT_TOKEN, chat: env.TELEGRAM_CHAT_ID }
  : undefined;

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
  getStarted: `${DASHBOARD_ORIGIN}/get-started`,
  /** Back from a paid checkout: Billing says it worked. */
  upgraded: `${DASHBOARD_ORIGIN}/settings/billing?upgraded=1`,
  apiKeys: `${DASHBOARD_ORIGIN}/settings/api-keys`,
  oauthConsent: `${DASHBOARD_ORIGIN}/oauth/consent`,
  mcpSettings: `${DASHBOARD_ORIGIN}/settings/mcp`,
  invitation: (id: string) => `${DASHBOARD_ORIGIN}/invite/${id}`,
};

/** Where a customer manages their plan; undefined without a dashboard to send them to. */
export const planSettingsUrl = DASHBOARD_ORIGIN ? `${DASHBOARD_ORIGIN}/?settings=plan` : undefined;

/**
 * The accounts allowed into the admin panel (comma separated, one in prod):
 * a Worker secret, because this repo is public and those ids are the only
 * thing standing between a signed-in customer and the admin surface. Unset
 * leaves [""], which no row can match, so everyone is refused.
 */
export const ADMIN_USER_IDS = (env.ADMIN_USER_ID ?? "").split(",").map((id: string) => id.trim());

export function isAdmin(userId: string | undefined): boolean {
  return !!userId && ADMIN_USER_IDS.includes(userId);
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
