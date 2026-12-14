// The gate, and the only server code of this app: wrangler.jsonc runs it
// before every request (run_worker_first), so someone who is not the
// administrator never receives the panel's HTML - not the nav, not the route
// names, nothing. The oRPC procedures and /admin/* routes refuse them anyway,
// but "the data is safe" is not the same as "the door looks open".
//
// Authority stays on the server: this asks GET /admin/check, whose status code
// *is* the answer (see requireAdmin in apps/cloud/server). Deliberately not a
// local comparison against a copy of ADMIN_USER_ID - two sources of truth for
// who the admin is would drift, silently, and lock out the real one.
//
// vite.config.ts runs the same function in `vite dev`.

type Env = {
  ASSETS: { fetch: typeof fetch };
  /** The API (wrangler.jsonc vars): must list this origin as ADMIN_ORIGIN. */
  SERVER_URL: string;
  /** Where a signed-out visitor goes to sign in. */
  APP_URL: string;
};

/** null lets the request through; otherwise the answer to send instead. */
export async function gate(request: Request, env: Pick<Env, "SERVER_URL" | "APP_URL">): Promise<Response | null> {
  // Vite's hashed bundles: unguessable without the HTML, which is gated, and
  // nothing account-specific. Checking them too would cost a round trip each.
  if (new URL(request.url).pathname.startsWith("/assets/")) return null;

  let status: number;
  try {
    // Cookies are not port-scoped, and prod scopes the session to
    // ".openinary.dev", so the dashboard's cookie reaches this host in both
    // environments and can simply be forwarded.
    const response = await fetch(`${env.SERVER_URL}/admin/check`, {
      headers: { cookie: request.headers.get("cookie") ?? "" },
    });
    status = response.status;
  } catch {
    // The auth server being unreachable is not a reason to let someone in.
    status = 403;
  }

  if (status === 204) return null;
  // Not signed in at all: send them somewhere a sign-in can actually happen.
  // There is no form here - the session cookie is shared with the dashboard.
  if (status === 401) return Response.redirect(env.APP_URL, 302);
  return new Response("Forbidden", {
    status: 403,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: Env) {
    const refused = await gate(request, env);
    if (refused) return refused;
    const response = await env.ASSETS.fetch(request);
    // The HTML was answered for one person's session: no shared cache keeps it.
    if (response.headers.get("content-type")?.startsWith("text/html")) {
      const headers = new Headers(response.headers);
      headers.set("cache-control", "private, no-store");
      return new Response(response.body, { status: response.status, headers });
    }
    return response;
  },
};
