import type { client } from "@/utils/orpc";

/**
 * The sample workspace behind the marketing site's live dashboard: the real
 * app, with this in place of the server. Everything lives in memory, so a
 * reload starts over, and nothing a visitor does leaves their browser.
 */
type Client = typeof client;
type Output<R extends keyof Client, P extends keyof Client[R]> = Client[R][P] extends (
  ...args: never[]
) => Promise<infer O>
  ? O
  : never;

export type DemoFile = { path: string; src: string; size: number; mtime: string };

const DAY = 86_400_000;
const now = Date.now();
const ago = (days: number) => new Date(now - days * DAY).toISOString();
const file = (path: string, src: string, size: number, days: number): DemoFile => ({ path, src, size, mtime: ago(days) });

const p = (name: string) => `/solutions/${name}.webp`;
export const CLIP = "/home-3/clip.mp4";
export const CLIP_POSTER = "/home-3/clip.jpg";

/** Sizes are the files' own, so the playground's before and after are true. */
export const files: Record<string, DemoFile[]> = {
  media: [
    file("handbag.webp", p("handbag"), 113780, 0.04),
    file("launch.mp4", CLIP, 313933, 0.3),
    file("lobby.webp", p("lobby"), 174054, 0.6),
    file("serum.webp", p("serum"), 34002, 1.1),
    file("sam.webp", p("portrait-1"), 35718, 2.2),
    file("dish.webp", p("dish"), 160376, 2.4),
    file("vases.webp", p("vases"), 108494, 3.5),
    file("nora.webp", p("portrait-2"), 11068, 4.1),
    file("products/vase-chalk.webp", p("vase"), 17174, 7),
    file("campaigns/winter-lobby.webp", p("lobby"), 174054, 9),
    file("campaigns/menu.webp", p("dish"), 160376, 9.5),
    file("campaigns/teaser.mp4", CLIP, 313933, 10),
  ],
  shop: [
    file("vase.webp", p("vase"), 17174, 12),
    file("handbag.webp", p("handbag"), 113780, 14),
    file("serum.webp", p("serum"), 34002, 15),
  ],
  archive: [file("2025/lobby.webp", p("lobby"), 174054, 200), file("2025/dish.webp", p("dish"), 160376, 210)],
};
export const folders: Record<string, Set<string>> = {
  media: new Set(["products", "campaigns"]),
  shop: new Set(),
  archive: new Set(["2025"]),
};

const bucket = (
  id: string,
  name: string,
  over: Partial<Output<"bucket", "list">[number]>,
): Output<"bucket", "list">[number] => ({
  id,
  name,
  active: false,
  isDefault: false,
  createdAt: ago(160),
  storageBytes: 0,
  storageFileCount: 0,
  cacheBytes: 0,
  cacheFileCount: 0,
  statsUpdatedAt: ago(0.1),
  environmentId: null,
  storage: "managed",
  connection: null,
  ...over,
});
const s3 = (provider: string, region: string, bucketName: string, endpoint: string, accessKeyHint: string) => ({
  storage: "external" as const,
  connection: { provider, region, bucketName, endpoint, prefix: null, accessKeyHint },
});

export const buckets: Output<"bucket", "list"> = [
  bucket("media", "media", { active: true, isDefault: true, environmentId: "prod", storageBytes: 18.4e9, storageFileCount: 21480, cacheBytes: 6.2e9, cacheFileCount: 88112 }),
  bucket("shop", "shop-images", { environmentId: "prod", createdAt: ago(90), storageBytes: 42.1e9, storageFileCount: 51377, cacheBytes: 9.8e9, cacheFileCount: 160204, ...s3("aws", "eu-west-3", "acme-shop", "https://s3.eu-west-3.amazonaws.com", "Q7TA") }),
  bucket("archive", "archive-2025", { environmentId: "staging", createdAt: ago(40), storageBytes: 120.6e9, storageFileCount: 9204, ...s3("r2", "auto", "acme-archive", "https://acme.r2.cloudflarestorage.com", "9f2c") }),
];
export const environments: Output<"bucket", "environments"> = [
  { id: "prod", name: "Production", color: "green" },
  { id: "staging", name: "Staging", color: "amber" },
];

export const user = {
  id: "demo-user",
  name: "Alex Morgan",
  email: "alex@example.com",
  emailVerified: true,
  image: null as string | null,
  createdAt: "2026-06-02T09:00:00.000Z",
  updatedAt: "2026-06-02T09:00:00.000Z",
};
export const session = {
  session: { id: "demo", token: "demo", userId: user.id, createdAt: ago(1), updatedAt: ago(1), expiresAt: new Date(now + 30 * DAY).toISOString(), activeOrganizationId: null },
  user,
};

/** Two months of traffic: a weekly rhythm over slow growth, the same on every load. */
const days = Array.from({ length: 61 }, (_, i) => {
  const day = Math.floor(now / DAY) * DAY - (60 - i) * DAY;
  const weekend = [0, 6].includes(new Date(day).getUTCDay()) ? 0.62 : 1;
  const wave = 1 + 0.12 * Math.sin(i * 1.7) + 0.08 * Math.sin(i * 0.6);
  const today = i === 60 ? 0.55 : 1;
  return {
    day,
    deliveries: Math.round((5200 + i * 62) * weekend * wave * today),
    transformations: Math.round((96 + i * 1.1) * weekend * wave * today),
  };
});

const people = { me: user.id, jo: "demo-jo", kim: "demo-kim" };
type Event = Output<"home", "events">["events"][number];
export const events: Event[] = (
  [
    [0.04, "Claude Code", "agent", "rename", "handbag.webp", 1],
    [0.3, "Alex Morgan", "user", "upload", "launch.mp4", 1],
    [0.6, "Jo Martin", "user", "upload", "lobby.webp", 3],
    [1.1, "checkout-service", "key", "upload", "serum.webp", 12],
    [2, "Cursor", "agent", "folder.create", "products", 1],
    [3, "Kim Novak", "user", "member.join", "Kim Novak", 1],
  ] as const
).map(([d, name, kind, action, target, count], i) => ({
  id: `e${i}`,
  t: now - d * DAY,
  actor: { id: null, name, kind },
  action,
  target,
  count,
  bucket: "media",
}));
export function record(actor: { name: string; kind: "user" | "agent" }, action: Event["action"], target: string) {
  events.unshift({ id: `n${events.length}`, t: Date.now(), actor: { id: null, ...actor }, action, target, count: 1, bucket: "media" });
}

const balance = (used: number) => ({ granted: 0, used, remaining: 0, unlimited: true, resetsAt: now + 16 * DAY });
const paths = ["w_800,f_auto/lobby.webp", "w_200,h_200,f_webp,q_70/handbag.webp", "w_1200,h_630,f_jpg,q_85/dish.webp", "w_1280,so_2,eo_6/launch.mp4", "w_400,f_auto/products/vase-chalk.webp", "w_128,h_128,g_face,f_auto,q_80/sam.webp", "w_800,f_auto/old-banner.webp"];
const deliveries: Output<"usage", "deliveries">["deliveries"] = Array.from({ length: 60 }, (_, i) => {
  const path = paths[(i * 5 + (i >> 2)) % paths.length]!;
  const missing = path.endsWith("old-banner.webp");
  return {
    id: `d${i}`,
    t: now - i * 47_000 - (i % 7) * 9_000,
    b: "media",
    p: path,
    k: path.endsWith(".mp4") ? "video" : "image",
    c: missing ? "NONE" : i % 13 === 4 ? "MISS" : "HIT",
    s: missing ? 404 : 200,
    cdn: missing ? 0 : 1,
    img: 0,
  };
});

const tools = [
  ["get_account", "Read account values", "read"],
  ["list_files", "List files", "read"],
  ["get_file", "Get a file and its URL", "read"],
  ["create_upload_url", "Upload files", "write"],
  ["create_folder", "Create folders", "write"],
  ["move", "Move files and folders", "write"],
  ["rename", "Rename files and folders", "write"],
  ["delete", "Delete files and folders", "delete"],
] as const;
export const mcp: Output<"mcp", "overview"> = {
  canManage: true,
  allowAgents: true,
  tools: tools.map(([name, label, kind]) => ({ name, label, kind, enabled: true })) as Output<"mcp", "overview">["tools"],
  agents: (["Claude Code", "Cursor"] as const).map((name, i) => ({
    id: `a${i}`,
    clientId: `c${i}`,
    name,
    connectedAt: ago(12 + i * 9),
    by: i ? { name: "Jo Martin", image: null, me: false } : { name: user.name, image: null, me: true },
    bucket: "media",
    lastCallAt: ago(0.04 + i),
    calls7d: i ? 38 : 214,
  })),
  calls: (
    [
      ["get_file", "handbag.webp"],
      ["list_files", ""],
      ["move", "products/vase-chalk.webp"],
      ["create_folder", "products"],
    ] as const
  ).map(([tool, target], i) => ({ id: `m${i}`, at: ago(0.04 + i * 0.02), clientId: "c0", agent: "Claude Code", tool, target, ok: true })),
  lastTerms: { name: user.name, at: ago(12) },
};
export function called(tool: string, target: string) {
  mcp.calls.unshift({ ...mcp.calls[0]!, id: `m${Date.now()}${tool}`, at: new Date().toISOString(), tool, target, ok: true });
  const agent = mcp.agents.find((a) => a.clientId === "c0");
  if (!agent) return;
  agent.calls7d++;
  agent.lastCallAt = new Date().toISOString();
}
const dropAgent = (is: (a: (typeof mcp.agents)[number]) => boolean) => {
  mcp.agents = mcp.agents.filter((a) => !is(a));
  return { success: true as const };
};

const apiKeys: Output<"apiKey", "list"> = [
  { id: "k1", name: "checkout-service", start: "oi_7fQ", enabled: true, bucketId: "shop", expiresAt: null, createdAt: ago(88), lastRequest: ago(0.01), createdBy: user.name },
  { id: "k2", name: "Website uploads", start: "oi_b2M", enabled: true, bucketId: "media", expiresAt: null, createdAt: ago(150), lastRequest: ago(0.2), createdBy: "Jo Martin" },
];
const members: Output<"team", "members"> = {
  members: [
    { id: "m1", userId: people.me, role: "owner", name: user.name, email: user.email, image: null },
    { id: "m2", userId: people.jo, role: "admin", name: "Jo Martin", email: "jo@example.com", image: null },
    { id: "m3", userId: people.kim, role: "member", name: "Kim Novak", email: "kim@example.com", image: null },
  ],
  invitations: [],
  seats: { used: 3, limit: 5 },
};

export const active = () => buckets.find((b) => b.active) ?? buckets[0]!;

/**
 * What each procedure the dashboard calls answers. Typed against the server's
 * own router, so a change there that this misses fails type-check. Anything
 * absent is refused with a sentence (demo/server.ts).
 */
export const procedures: { [R in keyof Client]?: { [P in keyof Client[R]]?: (input: never) => Output<R, P> } } = {
  bucket: {
    list: () => buckets,
    quota: () => ({ used: buckets.length, limit: 100, external: true }),
    environments: () => environments,
    select: ({ bucketId }: { bucketId: string }) => {
      for (const b of buckets) b.active = b.id === bucketId;
      return { success: true };
    },
    setDefault: ({ bucketId }: { bucketId: string }) => {
      for (const b of buckets) b.isDefault = b.id === bucketId;
      return { success: true };
    },
    rename: ({ bucketId, name }: { bucketId: string; name: string }) => {
      const b = buckets.find((x) => x.id === bucketId);
      if (b) b.name = name;
      return { success: true };
    },
    setEnvironment: ({ bucketId, environmentId }: { bucketId: string; environmentId: string | null }) => {
      const b = buckets.find((x) => x.id === bucketId);
      if (b) b.environmentId = environmentId;
      return { success: true };
    },
    create: ({ name }: { name: string }) => {
      const b = bucket(`b${buckets.length}`, name, { createdAt: new Date().toISOString() });
      buckets.push(b);
      files[b.id] = [];
      folders[b.id] = new Set();
      return b;
    },
  },
  apiKey: { list: () => apiKeys },
  usage: {
    get: () => ({
      planId: "early_access",
      planName: "Pay as you go",
      cancelsAt: null,
      renewsAt: now + 16 * DAY,
      pastDue: false,
      monthlyUsd: 5,
      credits: { grantedUsd: 5, usedUsd: 3.42, resetsAt: now + 16 * DAY },
      features: {
        storage_mb: balance(18_400),
        image_transformations: balance(2_140),
        video_processing_seconds: balance(1_260),
        cdn_requests: balance(128_400),
      },
    }),
    history: ({ start }: { start: number }) =>
      days
        .filter((d) => d.day >= start)
        .map((d) => ({ day: d.day, values: { cdn_requests: d.deliveries, image_transformations: d.transformations, video_processing_seconds: Math.round(d.transformations / 3), storage_mb_days: 18_400 } })),
    refused: () => ({ since: null, days: [] }),
    onboarding: () => ({ uploaded: true, onboarded: true }),
    deliveries: (f: { status: string; cache: string | null; search: string | null; bucketId: string | null }) => ({
      deliveries: deliveries.filter(
        (d) =>
          (f.status === "any" || (f.status === "ok" ? d.s < 400 : f.status === "4xx" && d.s >= 400)) &&
          (!f.cache || d.c === f.cache) &&
          (!f.bucketId || d.b === f.bucketId) &&
          (!f.search || d.p.includes(f.search)),
      ),
      nextCursor: null,
      source: "axiom",
      pageSize: 100,
      retentionDays: 365,
    }),
  },
  billing: { paymentMethod: () => ({ type: "card", brand: "visa", last4: "4242" }) },
  home: {
    summary: () => ({
      days,
      top: [
        { bucket: "media", path: "lobby.webp", n: 18_204 },
        { bucket: "media", path: "handbag.webp", n: 12_871 },
        { bucket: "media", path: "launch.mp4", n: 9_342 },
        { bucket: "media", path: "dish.webp", n: 6_120 },
        { bucket: "media", path: "sam.webp", n: 4_018 },
      ],
      alerts: { failedJobs: { count: 0, last: null }, unreachable: [] },
    }),
    events: (input: { limit?: number } | undefined) => ({ events: events.slice(0, input?.limit ?? 20), limit: 200 }),
  },
  mcp: {
    overview: () => mcp,
    revoke: ({ id }: { id: string }) => dropAgent((a) => a.id === id),
    consentContext: () => ({
      workspace: "Acme",
      role: "owner",
      user: { name: user.name, image: null },
      buckets: buckets.map(({ id, name, active, environmentId }) => {
        const env = environments.find((e) => e.id === environmentId);
        return { id, name, active, environment: env ? { name: env.name, color: env.color } : null };
      }),
    }),
  },
  agent: {
    disconnect: ({ clientId }: { clientId: string }) => dropAgent((a) => a.clientId === clientId),
    list: () => mcp.agents.filter((a) => a.by.me).map(({ clientId, name, connectedAt }) => ({ clientId, name, connectedAt })),
  },
  team: {
    overview: () => ({ enabled: true, current: user.id, role: "owner", accounts: [{ accountId: user.id, name: "Acme", logo: null, role: "owner" }] }),
    members: () => members,
    workspace: () => ({ name: "Acme", logo: null }),
  },
};
