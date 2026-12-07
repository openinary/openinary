import { REPO } from "@openinary/site";
import { NextResponse } from "next/server";
import { readVersion } from "shared";

export const dynamic = "force-dynamic";

/** The newest release on GitHub, asked at most once an hour; null when unreachable. */
async function latestRelease(fresh: boolean): Promise<{ version: string; url: string | null; at: string | null } | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(3000),
      // "Check for updates" asks GitHub again; otherwise once an hour.
      ...(fresh ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { tag_name?: string; html_url?: string; published_at?: string };
    return body.tag_name
      ? { version: body.tag_name.replace(/^v/, ""), url: body.html_url ?? null, at: body.published_at ?? null }
      : null;
  } catch {
    return null;
  }
}

const parse = (v: string) => v.replace(/^v/, "").match(/^(\d+)\.(\d+)\.(\d+)/)?.slice(1).map(Number);

/** True when `latest` is a higher x.y.z than `current`. */
function isNewer(latest: string, current: string) {
  const a = parse(latest);
  const b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export async function GET(req: Request) {
  const version = readVersion() ?? "latest";
  const release = await latestRelease(new URL(req.url).searchParams.has("fresh"));
  const latest = release?.version ?? null;
  return NextResponse.json({
    version,
    latest,
    updateAvailable: !!latest && isNewer(latest, version),
    /** The latest release's page and date, for "See changes". */
    releaseUrl: release?.url ?? null,
    releasedAt: release?.at ?? null,
  });
}
