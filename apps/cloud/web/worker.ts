// Serves the built SPA (wrangler.jsonc: assets, single-page-application) and
// proxies PostHog. Ingestion leaves on our own domain, so an ad blocker never
// sees a posthog.com request: unproxied, app.openinary.dev was losing roughly
// one signup in ten to blocked clients, and with it every $exception and the
// playground funnel, which only exist client-side. Only /ingest/* reaches
// this code (run_worker_first); every other path is a static asset.
export default {
  fetch(request: Request, env: { ASSETS: { fetch: typeof fetch } }) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/ingest/")) return env.ASSETS.fetch(request);
    const path = url.pathname.slice("/ingest".length);
    const host = /^\/(static|array)\//.test(path) ? "eu-assets.i.posthog.com" : "eu.i.posthog.com";
    // Path, query and trailing slash kept as sent: PostHog's API calls rely on it.
    return fetch(new Request(`https://${host}${path}${url.search}`, request));
  },
};
