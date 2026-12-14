import { logger, serializeError } from "@openinary/core";
import { Hono } from "hono";
import { AuthConfigError, claimSetup, hasAdmin, publicAuthOptions, readVersion } from "shared";
import { getAuth, getAuthPolicy } from "shared/auth";

/**
 * What the dashboard's own Next.js server used to answer, before the dashboard
 * became a static app: Better Auth, first-run setup, and the version check.
 * Mounted at the root; nginx forwards /api/auth/* with its prefix (Better
 * Auth's basePath) and /api/check-setup, /api/version without it.
 */
const dashboard = new Hono();

/**
 * Public: lets the frontend check its URL matches the configured one, and
 * tells the sign-in pages which methods to draw (SSO buttons, the password
 * form). Nothing secret: provider ids, names and types only.
 *
 * A broken AUTH_* config answers 200 with no methods and `authConfigError`
 * rather than a 500: Better Auth can't start on that config either, so every
 * sign-in would fail anyway, and this way the page can say why next to the
 * URL check instead of offering a form that can only error. The message names
 * the variable to fix, which is what the person reading it needs.
 */
dashboard.get("/api/auth/config", (c) => {
  const base = {
    betterAuthUrl: process.env.BETTER_AUTH_URL,
    // `tsx watch` sets no NODE_ENV; Next's dev server used to say "development",
    // which the sign-in page reads to accept localhost on another port.
    nodeEnv: process.env.NODE_ENV || "development",
  };
  try {
    return c.json({ ...base, ...publicAuthOptions(getAuthPolicy()) });
  } catch (error) {
    logger.error({ error: serializeError(error) }, "[Auth] Invalid sign-in configuration");
    return c.json({
      ...base,
      providers: [],
      passwordLogin: false,
      authConfigError:
        error instanceof AuthConfigError
          ? error.message
          : "The sign-in configuration couldn't be read. Check the server logs.",
    });
  }
});

/** Creates the first (admin) account on a fresh instance. */
dashboard.post("/api/auth/setup", async (c) => {
  try {
    if (await hasAdmin()) {
      return c.json({ error: "Setup already completed. Account creation is disabled." }, 403);
    }

    // SSO-only instances are set up by signing in: the first account is made
    // admin whichever way it arrives. This calls Better Auth server-side, past
    // the hook that closes the password routes, so it checks for itself.
    if (!getAuthPolicy().passwordLogin) {
      return c.json(
        {
          error:
            "Password sign-in is turned off on this instance. Sign in with single sign-on to finish setup.",
        },
        403,
      );
    }

    const body = await c.req.json().catch(() => ({}));
    const { email, password, name } = body as { email?: unknown; password?: unknown; name?: unknown };

    if (typeof email !== "string" || typeof password !== "string" || typeof name !== "string" || !email || !password || !name) {
      return c.json({ error: "Email, password, and name are required" }, 400);
    }
    if (password.length < 8) {
      return c.json({ error: "Password must be at least 8 characters long" }, 400);
    }
    if (
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)
    ) {
      return c.json(
        {
          error:
            "Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character",
        },
        400,
      );
    }

    // Atomic, so two setups racing on a fresh instance can't both create an
    // account (this call goes past the HTTP sign-up hook that claims it too).
    if (!(await claimSetup())) {
      return c.json({ error: "Setup is already in progress or completed. Reload the page." }, 409);
    }

    logger.info({ email }, "[Setup] Creating admin account");
    const authResponse = await (await getAuth()).api.signUpEmail({ body: { email, password, name } });
    logger.info({ email }, "[Setup] Admin account created");
    return c.json(authResponse, 201);
  } catch (error) {
    logger.error({ error: serializeError(error) }, "[Setup] Error creating admin account");
    const message = error instanceof Error && error.message ? error.message : "An error occurred while creating the account";
    return c.json({ error: message }, 500);
  }
});

// Who may sign up, sign in and with what is decided in shared/auth's hooks,
// for every route at once; this only hands requests over.
dashboard.on(["GET", "POST"], "/api/auth/*", async (c) => (await getAuth()).handler(c.req.raw));

dashboard.get("/check-setup", async (c) => {
  try {
    return c.json({ setupComplete: await hasAdmin() });
  } catch (error) {
    logger.error({ error: serializeError(error) }, "Error checking setup status");
    return c.json({ error: "Failed to check setup status" }, 500);
  }
});

type Release = { version: string; url: string | null; at: string | null };
const HOUR = 3_600_000;
// @openinary/site's REPO: that package ships TypeScript source the API build can't take.
const REPO = "openinary/openinary";
let cached: { release: Release | null; at: number } | undefined;

/** The newest release on GitHub, asked at most once an hour; null when unreachable. */
async function latestRelease(fresh: boolean): Promise<Release | null> {
  if (!fresh && cached && Date.now() - cached.at < HOUR) return cached.release;
  let release: Release | null = null;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const body = (await res.json()) as { tag_name?: string; html_url?: string; published_at?: string };
      if (body.tag_name) {
        release = { version: body.tag_name.replace(/^v/, ""), url: body.html_url ?? null, at: body.published_at ?? null };
      }
    }
  } catch {
    // unreachable: null, and asked again next time
  }
  // Only a found release is kept for the hour, so a GitHub blip isn't.
  if (release) cached = { release, at: Date.now() };
  return release;
}

const parse = (v: string) => v.replace(/^v/, "").match(/^(\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number);

/** True when `latest` is a higher x.y.z than `current`. */
export function isNewer(latest: string, current: string) {
  const a = parse(latest);
  const b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

dashboard.get("/version", async (c) => {
  const version = readVersion() ?? "latest";
  // "Check for updates" asks GitHub again; otherwise once an hour.
  const release = await latestRelease(c.req.query("fresh") !== undefined);
  const latest = release?.version ?? null;
  return c.json({
    version,
    latest,
    updateAvailable: !!latest && isNewer(latest, version),
    /** The latest release's page and date, for "See changes". */
    releaseUrl: release?.url ?? null,
    releasedAt: release?.at ?? null,
  });
});

export default dashboard;
