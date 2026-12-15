import { Clock, Crop, Film, Globe, HardDrive, KeyRound, TriangleAlert, Upload } from "lucide-react";

import { Photo } from "@/components/site/solution-shots";
import { ShotTile } from "@/components/site/ui";
import { cn } from "@/lib/utils";

/**
 * Life without Openinary, in three pictures built like the homepage's own
 * (components/site/illustrations.tsx): panels on a stage, one colour for what
 * the picture is about. Every value is a plausible example.
 */

const card = "rounded-[10px] bg-panel shadow-(--ill-shadow)";
const mono = "font-mono text-[9.5px] leading-none";
const line = "color-mix(in srgb, var(--ink-12) 16%, transparent)";

/* One photo, twelve exports. The photo was replaced, and three of them weren't. */
const formats = ["jpg", "webp", "avif"];
const widths = [
  { w: "400", box: "size-[17px]" },
  { w: "800", box: "size-[22px]" },
  { w: "1200", box: "size-[27px]" },
  { w: "1600", box: "size-[32px]" },
];
const stale = new Set(["800.jpg", "1600.webp", "400.avif"]);

function Exports() {
  return (
    <div className={cn(card, "w-[284px] overflow-hidden")}>
      <div className="flex items-center gap-2.5 border-b-[0.5px] border-ink-12/[0.08] px-3 py-2">
        <Photo src="handbag.webp" className="size-7 rounded-[5px] bg-white" />
        <div className="text-[10.5px] leading-[14px]">
          <p className="text-ink-12">bag-hero.jpg</p>
          <p className="text-ink-10">Replaced today</p>
        </div>
        <span className="ml-auto text-[10px] text-ink-10">12 exports</span>
      </div>
      <ul className="grid grid-cols-4 gap-1 px-2.5 py-1.5">
        {formats.flatMap((f) =>
          widths.map(({ w, box }) => {
            const name = `${w}.${f}`;
            const old = stale.has(name);
            return (
              <li key={name} className={cn("flex flex-col items-center gap-0.5 rounded-md pt-0.5 pb-1", old && "bg-warn/10 shadow-[inset_0_0_0_0.5px_var(--warn)]")}>
                <span className="grid h-[32px] place-items-center">
                  {/* The old photo: the same bag in last season's colour. */}
                  <Photo src="handbag.webp" className={cn("rounded-[4px] bg-white", box, old && "hue-rotate-[75deg] saturate-[0.6]")} />
                </span>
                <span className={cn(mono, old ? "text-warn" : "text-ink-10")}>{name}</span>
              </li>
            );
          }),
        )}
      </ul>
      <p className="flex items-center gap-1.5 border-t-[0.5px] border-ink-12/[0.08] px-3 py-2 text-[10px] leading-none text-warn">
        <TriangleAlert aria-hidden className="size-3" /> 3 files still show the old photo
      </p>
    </div>
  );
}

/* Three units go in, one that measures nothing comes out, past the plan. */
const usage = [
  { icon: Globe, amount: "250 GB", what: "delivered", credits: 250 },
  { icon: HardDrive, amount: "25 GB", what: "stored", credits: 25 },
  { icon: Crop, amount: "10,000", what: "resizes", credits: 10 },
];
const PLAN = 225;

function Credits() {
  const total = usage.reduce((n, u) => n + u.credits, 0);
  return (
    <div className="flex w-[276px] flex-col items-center">
      <div className="grid w-full grid-cols-3 gap-2">
        {usage.map((u) => (
          <div key={u.what} className={cn(card, "flex flex-col items-center px-1 py-2 text-center")}>
            <u.icon aria-hidden className="size-3.5 text-ink-10" />
            <span className="mt-1.5 text-[12px] leading-none font-medium text-ink-12 tabular-nums">{u.amount}</span>
            <span className="mt-1 text-[9.5px] leading-none text-ink-10">{u.what}</span>
          </div>
        ))}
      </div>
      <svg width="276" height="34" viewBox="0 0 276 34" fill="none" aria-hidden className="block">
        {[44, 138, 232].map((x, i) => {
          const d = `M${x} 0C${x} 20 138 14 138 34`;
          return (
            <g key={x}>
              <path d={d} stroke={line} />
              <path d={d} stroke="var(--warn)" strokeWidth="1.25" className="ill-flow" style={{ animationDelay: `${i * -1.7}s` }} />
            </g>
          );
        })}
        {usage.map((u, i) => (
          <text key={u.what} x={[30, 148, 246][i]} y={14} textAnchor={(["end", "start", "start"] as const)[i]} className="fill-ink-10 font-mono text-[8.5px]">
            ×{u.credits / Number(u.amount.replace(/\D/g, "")) === 1 ? "1" : "0.001"}
          </text>
        ))}
      </svg>
      <div className={cn(card, "w-[232px] p-3")}>
        <div className="flex items-baseline justify-between">
          <span className="text-[20px] leading-none font-medium tracking-[-0.03em] text-ink-12 tabular-nums">
            {total} <span className="text-[11px] tracking-normal text-ink-10">credits</span>
          </span>
          <span className="rounded-[4px] bg-bad-bg px-1.5 py-1 text-[9.5px] leading-none font-semibold text-bad">{total - PLAN} over</span>
        </div>
        <div className="relative mt-3 flex h-1.5 gap-px overflow-hidden rounded-full bg-ink-12/[0.06]">
          <span className="bg-ink-12/35" style={{ width: `${(PLAN / total) * 100}%` }} />
          <span className="flex-1 bg-bad" />
        </div>
        <p className="mt-2 flex justify-between text-[9.5px] leading-none text-ink-10">
          <span>Plan: {PLAN}</span>
          <span>Next plan required</span>
        </p>
      </div>
    </div>
  );
}

/* Six services held together by hand, one of them down, and nobody left to ask. */
const services = [
  { icon: Upload, label: "upload-api", x: 40, y: 24 },
  { icon: Crop, label: "resize-fn", x: 138, y: 24 },
  { icon: Globe, label: "cdn-rules", x: 236, y: 24 },
  { icon: HardDrive, label: "s3-media", x: 40, y: 92 },
  { icon: Film, label: "video-queue", x: 138, y: 92, down: true },
  { icon: KeyRound, label: "sign-urls", x: 236, y: 92 },
];
const wires = ["M58 24H120", "M156 24H218", "M40 59V74", "M58 92H120", "M156 92H218", "M236 59V74", "M138 59V74"];

function Pipeline() {
  return (
    <div className="relative h-[206px] w-[276px]">
      <svg width="276" height="120" viewBox="0 0 276 120" fill="none" aria-hidden className="absolute inset-0">
        {wires.map((d, i) => {
          const broken = i === 4 || i === 6;
          return (
            <g key={d}>
              <path d={d} stroke={broken ? "var(--bad)" : line} strokeDasharray={broken ? "3 3" : undefined} strokeOpacity={broken ? 0.7 : 1} />
              {broken ? null : <path d={d} stroke="var(--brand)" strokeWidth="1.25" className="ill-flow" style={{ animationDelay: `${i * -0.9}s` }} />}
            </g>
          );
        })}
      </svg>
      {services.map((s) => (
        <div key={s.label} className="absolute flex w-20 -translate-x-1/2 -translate-y-[18px] flex-col items-center" style={{ left: s.x, top: s.y }}>
          <span className={cn("relative grid size-9 place-items-center rounded-full bg-panel shadow-(--ill-shadow)", s.down ? "text-bad" : "text-ink-11")}>
            <s.icon aria-hidden className="size-3.5" strokeWidth={1.75} />
            {s.down ? <span className="ill-pulse absolute inset-0 rounded-full ring-1 ring-bad" /> : null}
          </span>
          <span className={cn(mono, "mt-1 py-0.5", s.down ? "text-bad" : "text-ink-10")}>{s.label}</span>
        </div>
      ))}
      <div className={cn(card, "absolute inset-x-1 bottom-0 flex items-center gap-2.5 px-3 py-2.5")}>
        <Photo src="portrait-2.webp" className="size-7 rounded-full object-[50%_20%] grayscale" />
        <div className="min-w-0 flex-1 text-[10.5px] leading-[14px]">
          <p className="truncate text-ink-12">
            <span className="text-bad">video-queue</span> is down
          </p>
          <p className="truncate text-ink-10">218 jobs waiting, author left</p>
        </div>
        <span className="flex items-center gap-1 text-[9.5px] text-ink-10">
          <Clock aria-hidden className="size-2.5" /> 03:12
        </span>
      </div>
    </div>
  );
}

export function Problems() {
  return (
    <ul className="mt-12 grid gap-x-[21px] gap-y-12 md:grid-cols-3">
      <ShotTile
        shot={<Exports />}
        shotClassName="place-content-center"
        zoom="max-sm:scale-95 md:scale-[0.72] lg:scale-100 xl:scale-[1.08]"
        title="One photo turns into twelve files"
        body="Four sizes, three formats, and someone to export, name and replace them when the photo changes."
      />
      <ShotTile
        shot={<Credits />}
        shotClassName="place-content-center"
        zoom="max-sm:scale-95 md:scale-[0.72] lg:scale-100 xl:scale-[1.08]"
        title="The bill is in a unit nobody uses"
        body="Gigabytes, sizes and minutes become credits. You learn what a month cost when the plan runs out."
      />
      <ShotTile
        shot={<Pipeline />}
        shotClassName="place-content-center"
        zoom="max-sm:scale-95 md:scale-[0.72] lg:scale-100 xl:scale-[1.08]"
        title="The pipeline becomes a job"
        body="A resize function, a video queue, a cache to purge, links to sign. It works until its author leaves."
      />
    </ul>
  );
}
