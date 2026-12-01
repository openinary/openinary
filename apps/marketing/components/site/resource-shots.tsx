/* eslint-disable @next/next/no-img-element -- avatars from github.com and small static photos */
import { GitHubMark } from "@/components/site/header";
import { SolarFolder, SolarLock } from "@/components/site/solar";
import { Photo } from "@/components/site/solution-shots";
import { Window } from "@/components/site/ui";
import { GITHUB_CONTRIBUTORS } from "@/lib/generated/sources";
import { cn } from "@/lib/utils";

/** Hero shots for /open-source and /security: the repository and a private file, as they really look. */

const tree = [
  { path: "apps/api", note: "The engine: uploads, transforms, delivery", commit: "feat: opt-in Postgres via DATABASE_URL" },
  { path: "apps/web", note: "The self-hosted dashboard", commit: "fix(web): pnpm dev works again under Turbopack" },
  { path: "apps/cloud", note: "Openinary Cloud, the hosted version", commit: "feat(cloud): upgrade dialog before checkout" },
  { path: "apps/docs", note: "openinary.dev/docs", commit: "docs(marketing): llms.txt says g_auto crops on salience" },
  { path: "packages/core", note: "Transform and storage services", commit: "feat: local S3 storage statistics" },
  { path: "packages/cli", note: "create-openinary", commit: "refactor: one source per contract" },
];

/** The GitHub page of the repository: files, last commits, licence and the people who wrote it. */
export function RepoShot() {
  const people = GITHUB_CONTRIBUTORS.slice(0, 8);
  return (
    <Window className="mx-auto max-w-[920px]">
      <div className="flex h-11 items-center gap-2 border-b-[0.5px] border-rule px-4 text-[12.5px]">
        <GitHubMark className="size-4" />
        <span className="text-ink-11">openinary /</span>
        <span className="font-medium text-ink-12">openinary</span>
        <span className="rounded-full px-2 py-px text-[10px] text-ink-10 shadow-[inset_0_0_0_0.5px_var(--color-rule-strong)]">Public</span>
        <span className="ml-auto rounded-md bg-ink-12/[0.05] px-2.5 py-1 text-[11px] text-ink-11">★ Star</span>
      </div>
      <div className="grid md:grid-cols-[1fr_220px]">
        <div className="min-w-0 border-rule md:border-r-[0.5px]">
          <div className="flex items-center gap-2 bg-ink-12/[0.02] px-4 py-2.5 text-[11.5px]">
            <img src="https://github.com/florianheysen.png?size=40" alt="" className="size-5 rounded-full" />
            <span className="text-ink-12">florianheysen</span>
            <span className="truncate text-ink-10">feat(cloud): upgrade dialog before checkout (#261)</span>
            <span className="ml-auto shrink-0 text-ink-9">2 days ago</span>
          </div>
          <ul className="divide-y-[0.5px] divide-rule border-t-[0.5px] border-rule">
            {tree.map((t) => (
              <li key={t.path} className="flex items-center gap-3 px-4 py-2.5 text-[11.5px]">
                <SolarFolder aria-hidden className="size-3.5 shrink-0 text-info" />
                <span className="w-[110px] shrink-0 font-mono text-ink-12">{t.path}</span>
                <span className="truncate text-ink-10">{t.commit}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="hidden flex-col gap-4 p-4 text-[11.5px] md:flex">
          <div>
            <p className="font-medium text-ink-12">About</p>
            <p className="mt-1.5 leading-[17px] text-ink-11">Open-source, self-hostable alternative to Cloudinary.</p>
          </div>
          <p className="text-ink-10">⚖ AGPL-3.0 license</p>
          <div>
            <p className="font-medium text-ink-12">Contributors</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {people.map((u) => (
                <img key={u} src={`https://github.com/${u}.png?size=48`} alt="" loading="lazy" className="size-6 rounded-full bg-ink-3" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </Window>
  );
}

const url = (size: string) => (
  <>
    /authenticated/<span className="text-brand-strong">s--9f2c…</span>/{size}/users/leo.jpg
  </>
);

function Request({ status, ok, children, path }: { status: string; ok: boolean; children: React.ReactNode; path: React.ReactNode }) {
  return (
    <Window className="min-w-0">
      <div className="flex h-8 items-center gap-2 border-b-[0.5px] border-rule px-3 font-mono text-[10.5px]">
        <span className="truncate text-ink-10">{path}</span>
        <span className={cn("ml-auto shrink-0 rounded px-1.5 py-0.5", ok ? "bg-ok-bg text-ok" : "bg-bad-bg text-bad")}>{status}</span>
      </div>
      {children}
    </Window>
  );
}

/** A private profile photo: the signed link serves it, the same link with its size edited does not. */
export function SecurityShot() {
  return (
    <div className="mx-auto grid max-w-[860px] gap-4 md:grid-cols-2">
      <Request status="200" ok path={url("w_400")}>
        <Photo src="portrait-1.webp" className="aspect-[4/3] w-full object-[50%_30%]" />
      </Request>
      <Request status="401" ok={false} path={url("w_5000")}>
        <div className="grid aspect-[4/3] place-items-center bg-well">
          <div className="flex flex-col items-center gap-2 text-center">
            <SolarLock aria-hidden className="size-6 text-ink-10" />
            <p className="text-[13px] text-ink-12">Signature does not match</p>
            <p className="font-mono text-[10.5px] text-ink-10">HMAC-SHA256 · constant-time check</p>
          </div>
        </div>
      </Request>
    </div>
  );
}
