/**
 * The figures on /sponsors, from the three places they live: GitHub (the
 * code and community), PostHog (visits, Cloud usage and self-hosted telemetry), Autumn (Cloud users and
 * deliveries) and Railway (the self-host template's deploys). Each source fails on its own: a missing key or a slow API leaves
 * its section without numbers, never the page down.
 *
 * Worker secrets (`npx wrangler secret put … --name marketing`), each optional:
 *   GITHUB_TOKEN              a fine-grained token, public repositories read-only.
 *                             Without it GitHub's per-IP quota (60/h, search
 *                             10/min) is shared with every other Worker and runs out.
 *   POSTHOG_PERSONAL_API_KEY  a personal key with query:read on the project
 *   POSTHOG_PROJECT_ID        the project's numeric id (EU cloud)
 *   AUTUMN_SECRET_KEY         the live secret key (am_sk_live_…)
 *   RAILWAY_TOKEN             a workspace token: reads the Railway template's
 *                             deploys (it can do more, keep it secret)
 */

import { REPO } from "@openinary/site";
import { after } from "next/server";

const HOUR = 3600;

export type Month = { month: string; value: number };

export type Transparency = {
  updatedAt: string;
  github: {
    stars: number;
    forks: number;
    contributors: number;
    mergedPrs: number;
    releases: number;
    openIssues: number;
  } | null;
  /** Over 90 days, as long as a sponsor's place. */
  usage: {
    visitorsByMonth: Month[];
    signupsByMonth: Month[];
    visitors: number;
    views: number;
    signups: number;
    /** People signed in to the Cloud dashboard. */
    activeUsers: number;
    uploads: number;
  } | null;
  selfHosted: {
    activeByMonth: Month[];
    installsByMonth: Month[];
    installs: number;
    installs90d: number;
    active90d: number;
    /** Still sending heartbeats, and first did more than 90 days ago. */
    longRunning: number;
  } | null;
  cloud: {
    users: number;
    usersByMonth: Month[];
    /** Files served from the CDN over 90 days, null if only that part failed. */
    deliveries: number | null;
  } | null;
  railway: {
    /** Times the template was deployed, all time. */
    deploys: number;
  } | null;
};

/**
 * Cloudflare's edge cache in front of a slow call, stale-while-revalidate:
 * past `ttl` seconds the last value is still served at once and refreshed
 * after the response (so no visitor waits on GitHub, PostHog or Autumn once a
 * location has a value), and a failed refresh (null) keeps the last good
 * value instead of turning it into "n/a". Only a location's very first visit
 * waits. Entries live `ttl * 24` so a long-unvisited location doesn't serve
 * something ancient. Outside a Worker (next dev) there is no cache and it just runs.
 */
export async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!cache) return load();
  const url = `https://transparency.openinary.internal/swr/${key}`;
  const put = (at: number, value: T) =>
    cache.put(url, new Response(JSON.stringify({ at, value }), { headers: { "Cache-Control": `max-age=${ttl * 24}` } }));
  // An entry stamped this way is considered fresh for `seconds` more, then retried.
  const retryIn = (seconds: number) => Date.now() - (ttl - Math.min(ttl, seconds)) * 1000;

  const hit = await cache.match(url);
  const entry = hit ? ((await hit.json()) as { at: number; value: T }) : null;

  const refresh = async (): Promise<T> => {
    const value = await load();
    if (value === null && entry && entry.value !== null) {
      // The source failed: keep what we had, ask again in 5 minutes.
      await put(retryIn(300), entry.value);
      return entry.value;
    }
    // A source that has never answered is asked again in 5 minutes, not on every visit.
    await put(value === null ? retryIn(300) : Date.now(), value);
    return value;
  };

  if (!entry) return refresh();
  if (Date.now() - entry.at > ttl * 1000) {
    // Claim the refresh for a minute so concurrent visitors don't all start one.
    await put(retryIn(60), entry.value);
    after(refresh);
  }
  return entry.value;
}

/** Thrown when a source has no credentials: expected, so not logged. */
class NotConfigured extends Error {}

/** Settles a source without letting it take the page down. */
async function settle<T>(name: string, load: () => Promise<T>): Promise<T | null> {
  try {
    // A slow source gives up after 8s instead of holding the whole page.
    return await Promise.race([
      load(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timed out after 8s")), 8000)),
    ]);
  } catch (error) {
    if (!(error instanceof NotConfigured)) console.error("transparency: source failed", name, error);
    return null;
  }
}

const monthOf = (date: string | number | Date) => new Date(date).toISOString().slice(0, 7);

/** The last twelve calendar months, oldest first, as YYYY-MM. None before the launch, in July 2026: they would only be empty bars. */
function lastMonths(): string[] {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => monthOf(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (11 - i), 1))).filter(
    (m) => m >= "2026-07",
  );
}

/** Fills the months a source had nothing for with 0 (or the running total). */
function series(values: Map<string, number>, months: string[], cumulative = false, before = 0): Month[] {
  let total = before;
  return months.map((month) => {
    const v = values.get(month) ?? 0;
    total += v;
    return { month, value: cumulative ? total : v };
  });
}

// ---- GitHub ----

async function gh(path: string): Promise<Response> {
  const token = process.env.GITHUB_TOKEN;
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "openinary-transparency",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${path}: ${res.status}`);
  return res;
}

/** A list's total from its last page link, with one item per page. */
async function countOf(path: string): Promise<number> {
  const res = await gh(`${path}${path.includes("?") ? "&" : "?"}per_page=1`);
  const last = res.headers.get("link")?.match(/[?&]page=(\d+)>; rel="last"/);
  if (last) return Number(last[1]);
  return ((await res.json()) as unknown[]).length;
}

async function github(): Promise<Transparency["github"]> {
  const repo = (await (await gh(`/repos/${REPO}`)).json()) as {
    stargazers_count: number;
    forks_count: number;
    open_issues_count: number;
  };
  const [contributors, releases, merged, openPrs] = await Promise.all([
    countOf(`/repos/${REPO}/contributors?anon=true`),
    countOf(`/repos/${REPO}/releases`),
    gh(`/search/issues?q=${encodeURIComponent(`repo:${REPO} is:pr is:merged`)}&per_page=1`).then(
      async (r) => ((await r.json()) as { total_count: number }).total_count,
    ),
    gh(`/search/issues?q=${encodeURIComponent(`repo:${REPO} is:pr is:open`)}&per_page=1`).then(
      async (r) => ((await r.json()) as { total_count: number }).total_count,
    ),
  ]);

  return {
    stars: repo.stargazers_count,
    forks: repo.forks_count,
    contributors,
    mergedPrs: merged,
    releases,
    // GitHub counts open pull requests as issues; these are issues alone.
    openIssues: Math.max(0, repo.open_issues_count - openPrs),
  };
}

// ---- PostHog ----

async function hogql(query: string): Promise<unknown[][]> {
  const key = process.env.POSTHOG_PERSONAL_API_KEY;
  const project = process.env.POSTHOG_PROJECT_ID;
  if (!key || !project) throw new NotConfigured("PostHog");
  const res = await fetch(`https://eu.posthog.com/api/projects/${project}/query/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: { kind: "HogQLQuery", query } }),
  });
  if (!res.ok) throw new Error(`PostHog: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { results: unknown[][] }).results;
}

const monthly = (rows: unknown[][]) => new Map(rows.map(([m, n]) => [monthOf(String(m)), Number(n)]));

/** A page opened on the site, by anyone PostHog doesn't know as a bot. Same categories as the project's own filter. */
const VISIT = "event = '$pageview' AND properties.$host = 'openinary.dev' AND properties.$virt_traffic_category IN ('regular', 'no_user_agent')";

async function usage(): Promise<Transparency["usage"]> {
  const months = lastMonths();
  const [visitors, signups, totals] = await Promise.all([
    // People who opened the marketing site, the docs included, each month.
    hogql(`
      SELECT toStartOfMonth(timestamp) AS m, count(DISTINCT person_id)
      FROM events
      WHERE ${VISIT}
        AND timestamp >= toStartOfMonth(now() - INTERVAL 11 MONTH)
      GROUP BY m ORDER BY m`),
    // Cloud accounts created (the server sends it at sign-up).
    hogql(`
      SELECT toStartOfMonth(timestamp) AS m, count()
      FROM events
      WHERE event = 'cloud_account_created'
        AND timestamp >= toStartOfMonth(now() - INTERVAL 11 MONTH)
      GROUP BY m ORDER BY m`),
    // The last 90 days in one row. Signed-in people only for the dashboard: its
    // sign-in page is public.
    hogql(`
      SELECT
        count(DISTINCT if(${VISIT}, person_id, NULL)),
        countIf(${VISIT}),
        countIf(event = 'cloud_account_created'),
        count(DISTINCT if(properties.$host = 'app.openinary.dev' AND properties.$is_identified = true, person_id, NULL)),
        sumIf(toInt(properties.files), event = 'asset_uploaded')
      FROM events
      WHERE timestamp >= now() - INTERVAL 90 DAY`),
  ]);
  return {
    visitorsByMonth: series(monthly(visitors), months),
    signupsByMonth: series(monthly(signups), months),
    visitors: Number(totals[0]?.[0] ?? 0),
    views: Number(totals[0]?.[1] ?? 0),
    signups: Number(totals[0]?.[2] ?? 0),
    activeUsers: Number(totals[0]?.[3] ?? 0),
    uploads: Number(totals[0]?.[4] ?? 0),
  };
}

/**
 * Self-hosted servers, from their anonymous telemetry (apps/api/src/utils/
 * telemetry.ts): `instance_started` once per install, `daily_heartbeat` every
 * 24h while running. distinct_id is the instance id. Servers with telemetry
 * off aren't counted, so these are floors.
 */
async function selfHosted(): Promise<Transparency["selfHosted"]> {
  const months = lastMonths();
  const [byMonth, totals] = await Promise.all([
    hogql(`
      SELECT toStartOfMonth(timestamp) AS m,
        uniqIf(distinct_id, event = 'daily_heartbeat'),
        uniqIf(distinct_id, event = 'instance_started')
      FROM events
      WHERE event IN ('daily_heartbeat', 'instance_started')
        AND timestamp >= toStartOfMonth(now() - INTERVAL 11 MONTH)
      GROUP BY m ORDER BY m`),
    hogql(`
      SELECT
        uniqIf(distinct_id, event = 'instance_started'),
        uniqIf(distinct_id, event = 'instance_started' AND first_seen >= now() - INTERVAL 90 DAY),
        uniqIf(distinct_id, event = 'daily_heartbeat' AND last_seen >= now() - INTERVAL 90 DAY),
        uniqIf(distinct_id, event = 'daily_heartbeat' AND last_seen >= now() - INTERVAL 30 DAY AND first_seen < now() - INTERVAL 90 DAY)
      FROM (
        SELECT distinct_id, event, min(timestamp) AS first_seen, max(timestamp) AS last_seen
        FROM events
        WHERE event IN ('daily_heartbeat', 'instance_started') AND timestamp >= now() - INTERVAL 3 YEAR
        GROUP BY distinct_id, event
      )`),
  ]);
  const column = (i: number) => new Map(byMonth.map((r) => [monthOf(String(r[0])), Number(r[i])]));
  const t = totals[0] ?? [];
  return {
    activeByMonth: series(column(1), months),
    installsByMonth: series(column(2), months),
    installs: Number(t[0] ?? 0),
    installs90d: Number(t[1] ?? 0),
    active90d: Number(t[2] ?? 0),
    longRunning: Number(t[3] ?? 0),
  };
}

// ---- Autumn ----

async function autumnSql(sql: string): Promise<unknown[][]> {
  const key = process.env.AUTUMN_SECRET_KEY;
  if (!key) throw new NotConfigured("Autumn");
  const res = await fetch("https://api.useautumn.com/v1/analytics.query", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "x-api-version": "2.6.0", "Content-Type": "application/json" },
    body: JSON.stringify({ sql }),
  });
  if (!res.ok) throw new Error(`Autumn: ${res.status} ${(await res.text()).slice(0, 200)}`);
  // Newline-delimited JSON: columns, one line per row, then end or error.
  const rows: unknown[][] = [];
  for (const line of (await res.text()).split("\n")) {
    if (!line.trim()) continue;
    const msg = JSON.parse(line) as { type: string; values?: unknown[]; message?: string };
    if (msg.type === "row" && msg.values) rows.push(msg.values);
    if (msg.type === "error") throw new Error(`Autumn: ${msg.message}`);
  }
  return rows;
}

/** Files delivered from the CDN over 90 days, every account together. */
async function deliveries(): Promise<number> {
  const key = process.env.AUTUMN_SECRET_KEY;
  if (!key) throw new NotConfigured("Autumn");
  const res = await fetch("https://api.useautumn.com/v1/events.aggregate", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "x-api-version": "2.6.0", "Content-Type": "application/json" },
    body: JSON.stringify({ feature_id: "cdn_requests", range: "90d" }),
  });
  if (!res.ok) throw new Error(`Autumn: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const { total } = (await res.json()) as { total?: { cdn_requests?: { sum: number } } };
  if (!total?.cdn_requests) throw new Error("Autumn: no cdn_requests total");
  return total.cdn_requests.sum;
}

async function cloud(): Promise<Transparency["cloud"]> {
  const months = lastMonths();
  // One at a time: Autumn answers 429 to queries sent in parallel.
  const created = await autumnSql(
    "SELECT strftime(to_timestamp(created_at / 1000), '%Y-%m') AS month, count(*) FROM customers GROUP BY 1 ORDER BY 1",
  );
  const perMonth = new Map(created.map(([m, n]) => [String(m), Number(n)]));
  const before = [...perMonth].filter(([m]) => m < months[0]).reduce((n, [, v]) => n + v, 0);
  return {
    users: [...perMonth.values()].reduce((n, v) => n + v, 0),
    usersByMonth: series(perMonth, months, true, before),
    deliveries: await settle("autumn deliveries", deliveries),
  };
}

// ---- Railway ----

async function railwayGql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const token = process.env.RAILWAY_TOKEN;
  if (!token) throw new NotConfigured("Railway");
  const res = await fetch("https://backboard.railway.com/graphql/v2", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Railway: ${res.status} ${(await res.text()).slice(0, 200)}`);
  const { data, errors } = (await res.json()) as { data: T; errors?: { message: string }[] };
  if (errors?.length) throw new Error(`Railway: ${errors[0].message}`);
  return data;
}

type Template = { name: string; code: string; projects: number };

/**
 * The Openinary template on Railway: how often it was deployed. The same GraphQL fields Railway's own template
 * pages use (see github.com/IKatsuba/railway-template-kickback).
 */
async function railway(): Promise<Transparency["railway"]> {
  // A workspace token can't read `me`; its workspace comes from its projects.
  const { projects } = await railwayGql<{ projects: { edges: { node: { workspaceId: string } }[] } }>(
    "query { projects(first: 100) { edges { node { workspaceId } } } }",
  );
  const workspaces = [...new Set(projects.edges.map((e) => e.node.workspaceId))];
  const templates = (
    await Promise.all(
      workspaces.map((id) =>
        railwayGql<{ teamTemplates: { edges: { node: Template }[] } }>(
          `query ($teamId: String!) {
            teamTemplates(teamId: $teamId) { edges { node { name code projects } } }
          }`,
          { teamId: id },
        ),
      ),
    )
  ).flatMap((d) => d.teamTemplates.edges.map((e) => e.node));
  // Only Openinary's: the account may publish other templates.
  const ours = templates.filter((t) => /openinary/i.test(`${t.name} ${t.code}`));
  if (ours.length === 0) throw new Error("Railway: no Openinary template in these workspaces");
  return {
    deploys: ours.reduce((n, t) => n + Number(t.projects ?? 0), 0),
  };
}

export async function getTransparency(): Promise<Transparency> {
  const [gitHub, usageData, selfHostedData, cloudData, railwayData] = await Promise.all([
    cached("github-v1", HOUR, () => settle("github", github)),
    cached("usage-v4", HOUR, () => settle("posthog", usage)),
    cached("selfhosted-v3", HOUR, () => settle("posthog self-hosted", selfHosted)),
    cached("cloud-v1", HOUR, () => settle("autumn", cloud)),
    cached("railway-v2", HOUR, () => settle("railway", railway)),
  ]);
  return {
    updatedAt: new Date().toISOString(),
    github: gitHub,
    usage: usageData,
    selfHosted: selfHostedData,
    cloud: cloudData,
    railway: railwayData,
  };
}

/** The figures the homepage shows as proof, from the same hourly cache as /sponsors. */
export async function getProof() {
  const [gitHub, servers] = await Promise.all([
    cached("github-v1", HOUR, () => settle("github", github)),
    cached("selfhosted-v3", HOUR, () => settle("posthog self-hosted", selfHosted)),
  ]);
  return {
    installs: servers?.installs ?? null,
    stars: gitHub?.stars ?? null,
    contributors: gitHub?.contributors ?? null,
    releases: gitHub?.releases ?? null,
  };
}
