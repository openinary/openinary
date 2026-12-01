import { Chip, Photo } from "@/components/site/solution-shots";
import { DOCKER_COMPOSE_YML } from "@/lib/generated/sources";
import { SolarKey, SolarLock, SolarPlay, SolarUpload } from "@/components/site/solar";
import { freeStorageLabel } from "@/lib/pricing";
import { cn } from "@/lib/utils";

/**
 * The four tiles of each /solutions page: a real photo doing the job the tile
 * describes, with a little of the product around it. Names, sizes and numbers
 * are plausible examples. Each sits centred on the tile's flat stage.
 */

const card = "rounded-[10px] bg-panel shadow-(--ill-shadow)";
const mono = "font-mono text-[10.5px] leading-4";

function Bar({ value, tone = "bg-brand-500", className }: { value: number; tone?: string; className?: string }) {
  return (
    <div className="h-1 overflow-hidden rounded-full bg-ink-12/[0.06]">
      <div className={cn("h-full rounded-full", tone, className)} style={{ width: `${value}%` }} />
    </div>
  );
}

/** A file on its way up, or done. */
function UploadRow({ src, name, value, label }: { src: string; name: string; value: number; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Photo src={src} className="size-9 shrink-0 rounded-md bg-white" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex justify-between gap-2 text-[10.5px] leading-none">
          <span className="truncate text-ink-12">{name}</span>
          <span className={value === 100 ? "text-ok" : "text-ink-10"}>{label}</span>
        </div>
        <Bar value={value} tone={value === 100 ? "bg-ok/70" : "bg-brand-500"} />
      </div>
    </div>
  );
}

/** A delivery line: what was asked for, and how fast it came back. */
function LogRow({ src, path, ms, hit = true }: { src: string; path: string; ms: string; hit?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 px-3 py-2">
      <Photo src={src} className="size-6 shrink-0 rounded bg-white" />
      <span className={cn(mono, "min-w-0 flex-1 truncate text-ink-11")}>{path}</span>
      <span className={cn("text-[9.5px] font-semibold", hit ? "text-ok" : "text-warn")}>{hit ? "HIT" : "MISS"}</span>
      <span className="w-9 text-right text-[10px] text-ink-10">{ms}</span>
    </div>
  );
}

/* ------------------------------------------------------------ developers -- */

export function DevUploads() {
  return (
    <div className={cn(card, "w-[260px] p-3")}>
      <div className="flex items-center gap-2 rounded-md border-[0.5px] border-dashed border-ink-12/15 px-3 py-2.5 text-[10.5px] text-ink-10">
        <SolarUpload className="size-3.5" /> POST /upload · signed in the browser
      </div>
      <div className="mt-3 flex flex-col gap-3">
        <UploadRow src="portrait-2.webp" name="users/sam.jpg" value={100} label="done" />
        <UploadRow src="portrait-1.webp" name="users/leo.jpg" value={64} label="64%" />
      </div>
    </div>
  );
}

export function DevSizes() {
  return (
    <div className="flex items-end gap-4">
      {[
        { size: "size-28", label: "w_320" },
        { size: "size-16", label: "w_160" },
        { size: "size-9", label: "w_48" },
      ].map((s) => (
        <div key={s.label} className="flex flex-col items-center gap-2">
          <Photo src="portrait-1.webp" className={cn(s.size, "rounded-full object-[50%_30%] shadow-[0_0_0_2px_var(--panel),0_0_0_2.5px_var(--hair)]")} />
          <Chip>{s.label}</Chip>
        </div>
      ))}
    </div>
  );
}

function VideoPoster({ src, chip, status }: { src: string; chip: string; status: React.ReactNode }) {
  return (
    <div className={cn(card, "w-[264px] overflow-hidden")}>
      <div className="relative">
        <Photo src={src} className="aspect-video w-full" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <SolarPlay className="size-4" />
          </span>
        </span>
        <Chip className="absolute top-2 left-2">{chip}</Chip>
      </div>
      <div className="px-3 py-2.5">{status}</div>
    </div>
  );
}

export function DevVideo() {
  return (
    <VideoPoster
      src="dish.webp"
      chip="/t/w_720,so_2,eo_12/tasting.mp4"
      status={
        <>
          <Bar value={58} className="ill-fill" />
          <div className="mt-2 flex justify-between text-[10px] leading-none text-ink-10">
            <span>202 · encoding</span>
            <span>Retry-After: 14</span>
          </div>
        </>
      }
    />
  );
}

export function DevLogs() {
  return (
    <div className={cn(card, "w-[280px] divide-y-[0.5px] divide-ink-12/[0.06]")}>
      <LogRow src="portrait-1.webp" path="/t/w_160,g_face/users/leo.jpg" ms="9 ms" />
      <LogRow src="portrait-2.webp" path="/t/w_160,g_face/users/sam.jpg" ms="11 ms" />
      <LogRow src="dish.webp" path="/t/w_720/tasting.mp4" ms="184 ms" hit={false} />
      <LogRow src="lobby.webp" path="/t/w_1200,f_auto/hero.jpg" ms="8 ms" />
    </div>
  );
}

/* -------------------------------------------------------------- startups -- */

export function StartupFree() {
  return (
    <div className={cn(card, "w-[250px] overflow-hidden")}>
      <Photo src="dish.webp" className="aspect-[16/9] w-full" />
      <div className="px-3 py-2.5">
        <div className="flex justify-between text-[10.5px] leading-none">
          <span className="text-ink-12">Free plan</span>
          <span className="text-ink-10">212 MB of {freeStorageLabel}</span>
        </div>
        <div className="mt-2">
          <Bar value={41} />
        </div>
        <p className="mt-2 text-[10px] leading-none text-ink-10">No card on file</p>
      </div>
    </div>
  );
}

export function StartupUsage() {
  const rows = [
    { label: "Transformations", value: "$20.00", w: 76 },
    { label: "Storage", value: "$2.50", w: 18 },
    { label: "Video", value: "$2.50", w: 18 },
    { label: "CDN requests", value: "$1.00", w: 8 },
  ];
  return (
    <div className={cn(card, "flex w-[240px] gap-3 p-3")}>
      <div className="flex flex-1 flex-col gap-2">
        <div className="flex justify-between text-[10.5px] leading-none">
          <span className="text-ink-11">This month</span>
          <span className="text-ink-12">$26.00</span>
        </div>
        {rows.map((r) => (
          <div key={r.label}>
            <div className="mb-1 flex justify-between text-[9.5px] leading-none text-ink-10">
              <span>{r.label}</span>
              <span>{r.value}</span>
            </div>
            <Bar value={r.w} tone="bg-ink-12/30" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function StartupUrls() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className={cn(card, mono, "px-2.5 py-1.5 text-ink-10 line-through decoration-ink-12/30")}>
        res.cloudinary.com/tablo/image/upload/w_400/leo.jpg
      </div>
      <div className={cn(card, mono, "px-2.5 py-1.5 text-ink-11")}>
        <span className="text-brand-strong">cdn.openinary.dev/b/tablo/t</span>/w_400/leo.jpg
      </div>
      <Photo src="portrait-1.webp" className="size-20 rounded-full object-[50%_30%]" />
    </div>
  );
}

export function StartupInHouse() {
  return (
    <div className="flex items-center gap-3">
      <div className={cn(card, mono, "w-[190px] px-3 py-2.5 text-ink-10")}>
        <p className="text-ink-12">$ npx create-openinary</p>
        <p>
          <span className="text-ok">✓</span> bucket: tablo-media
        </p>
        <p>
          <span className="text-ok">✓</span> same URLs, your server
        </p>
      </div>
      <Photo src="dish.webp" className="size-24 rounded-[10px]" />
    </div>
  );
}

/* -------------------------------------------------------------- agencies -- */

const sites = [
  { src: "dish.webp", bucket: "luce-media" },
  { src: "lobby.webp", bucket: "nord-assets" },
  { src: "vases.webp", bucket: "terre-shop" },
];

export function AgencySyntax() {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex gap-2.5">
        {sites.map((s) => (
          <div key={s.src} className="flex flex-col items-center gap-1.5">
            <Photo src={s.src} className="h-20 w-24 rounded-md" />
            <span className="font-mono text-[9.5px] text-ink-10">{s.bucket}</span>
          </div>
        ))}
      </div>
      <div className={cn(card, mono, "px-2.5 py-1.5 text-ink-11")}>
        /b/<span className="text-ink-12">*</span>/t/<span className="text-brand-strong">w_800,f_auto</span>/hero.jpg
      </div>
    </div>
  );
}

export function AgencyKeys() {
  const keys = [
    { src: "dish.webp", name: "luce-web", tone: "bg-ok" },
    { src: "lobby.webp", name: "nord-web", tone: "bg-ok" },
    { src: "vases.webp", name: "terre-web (old)", tone: "bg-ink-9", off: true },
  ];
  return (
    <div className={cn(card, "w-[250px] divide-y-[0.5px] divide-ink-12/[0.06]")}>
      {keys.map((k) => (
        <div key={k.name} className={cn("flex items-center gap-2.5 px-3 py-2.5", k.off && "opacity-45")}>
          <Photo src={k.src} className="size-7 shrink-0 rounded-md" />
          <span className={cn("flex-1 text-[11px] text-ink-12", k.off && "line-through")}>{k.name}</span>
          <SolarKey className="size-3.5 text-ink-10" />
          <span className={cn("size-1.5 rounded-full", k.tone)} />
        </div>
      ))}
    </div>
  );
}

export function AgencyUploader() {
  return (
    <div className={cn(card, "w-[260px] p-3")}>
      <p className="text-[10.5px] text-ink-10">Trattoria Luce · Media</p>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Photo src="dish.webp" className="aspect-square w-full rounded" />
        <Photo src="lobby.webp" className="aspect-square w-full rounded opacity-30" />
        <span className="grid aspect-square place-items-center rounded border-[0.5px] border-dashed border-ink-12/15 text-ink-10">
          <SolarUpload className="size-4" />
        </span>
      </div>
      <div className="mt-3">
        <UploadRow src="dish.webp" name="menu-autumn.jpg" value={72} label="72%" />
      </div>
    </div>
  );
}

export function AgencyReport() {
  return (
    <div className={cn(card, "w-[260px] overflow-hidden")}>
      <div className="relative">
        <Photo src="lobby.webp" className="aspect-[16/7] w-full" />
        <div className="absolute inset-0 bg-linear-to-t from-black/70 to-transparent" />
        <p className="absolute bottom-2 left-3 text-[12px] text-white">Hôtel Nord · November</p>
      </div>
      <div className="grid grid-cols-3 gap-2 px-3 pt-1 pb-3">
        {[
          ["18,204", "deliveries"],
          ["94%", "cached"],
          ["0.2%", "failed"],
        ].map(([v, l]) => (
          <div key={l}>
            <p className="text-[15px] leading-5 tracking-[-0.02em] text-ink-12">{v}</p>
            <p className="text-[9.5px] text-ink-10">{l}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- ecommerce -- */

export function ShopFormats() {
  return (
    <div className="flex items-center gap-3">
      <Photo src="handbag.webp" className="size-32 rounded-[10px] bg-white" />
      <div className="flex flex-col gap-2">
        {[
          ["AVIF", "38 KB", true],
          ["WebP", "52 KB", false],
          ["JPEG", "121 KB", false],
        ].map(([f, s, best]) => (
          <div
            key={f as string}
            className={cn(card, "flex w-28 justify-between px-2.5 py-1.5 text-[10.5px] leading-none", best && "shadow-[inset_0_0_0_1px_#4d6cf3]")}
          >
            <span className={best ? "font-semibold text-brand-strong" : "text-ink-11"}>{f}</span>
            <span className="text-ink-10">{s}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ShopPad() {
  return (
    <div className="flex items-center gap-4">
      <div className="flex flex-col items-center gap-2">
        <Photo src="serum.webp" className="h-16 w-24 rounded-md" />
        <Chip>original</Chip>
      </div>
      <span className="text-ink-9">→</span>
      <div className="flex flex-col items-center gap-2">
        <div className="relative size-28 overflow-hidden rounded-md">
          <Photo src="serum.webp" className="absolute inset-0 size-full scale-125 blur-md" />
          <Photo src="serum.webp" className="absolute inset-x-0 top-1/2 h-auto w-full -translate-y-1/2 object-contain" />
        </div>
        <Chip>c_pad,b_blurred</Chip>
      </div>
    </div>
  );
}

export function ShopImport() {
  return (
    <div className={cn(card, "flex w-[260px] flex-col gap-3 p-3")}>
      <p className="flex justify-between text-[10.5px] leading-none text-ink-10">
        <span>Importing new-in/</span>
        <span>212 of 340</span>
      </p>
      <UploadRow src="handbag.webp" name="satchel-tan-01.jpg" value={100} label="done" />
      <UploadRow src="serum.webp" name="serum-amber-30ml.jpg" value={100} label="done" />
      <UploadRow src="vase.webp" name="vase-chalk-s.jpg" value={46} label="retrying" />
    </div>
  );
}

export function ShopVideo() {
  return (
    <VideoPoster
      src="vases.webp"
      chip="so_2 · poster"
      status={
        <div className="flex justify-between text-[10px] leading-none text-ink-10">
          <span className="text-ink-12">collection-spring.mp4</span>
          <span>MP4 · 12 s</span>
        </div>
      }
    />
  );
}

/* ------------------------------------------------------------------ home -- */

/** The same photo, its Cloudinary URL and the Openinary one. */
export function HomeSyntax() {
  return (
    <div className="flex flex-col items-center gap-2.5">
      <Photo src="handbag.webp" className="size-24 rounded-[10px] bg-white" />
      <div className={cn(card, mono, "px-2.5 py-1.5 text-ink-10 line-through decoration-ink-12/30")}>
        res.cloudinary.com/…/w_600,c_fill/bag.jpg
      </div>
      <div className={cn(card, mono, "px-2.5 py-1.5 text-ink-11")}>
        <span className="text-brand-strong">media.shop.com/t</span>/w_600,c_fill/bag.jpg
      </div>
    </div>
  );
}

/** One photo from the cache, wherever it's asked for. */
export function HomeCache() {
  return (
    <div className={cn(card, "w-[270px] overflow-hidden")}>
      <div className="relative">
        <Photo src="lobby.webp" className="aspect-[16/7] w-full" />
        <Chip className="absolute top-2 left-2">/t/w_1200,f_auto/lobby.jpg</Chip>
      </div>
      <div className="divide-y-[0.5px] divide-ink-12/[0.06]">
        {[
          ["first request", "MISS", "212 ms"],
          ["every one after", "HIT", "9 ms"],
        ].map(([l, h, ms]) => (
          <div key={l} className="flex items-center justify-between px-3 py-2 text-[10.5px] leading-none">
            <span className="text-ink-11">{l}</span>
            <span className="flex gap-3">
              <span className={cn("font-semibold", h === "HIT" ? "text-ok" : "text-warn")}>{h}</span>
              <span className="w-12 text-right text-ink-10">{ms}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The top of the compose file in the repo, read at build. */
export function HomeCompose() {
  const lines = DOCKER_COMPOSE_YML.split("\n").filter((l) => l.trim()).slice(0, 7);
  return (
    <div className={cn(card, "w-[260px] overflow-hidden")}>
      <div className="flex items-center justify-between border-b-[0.5px] border-ink-12/[0.06] px-3 py-2 text-[10.5px]">
        <span className="font-mono text-ink-12">docker-compose.yml</span>
        <span className="text-ink-10">openinary/openinary</span>
      </div>
      <pre className={cn(mono, "overflow-hidden px-3 py-2.5 text-ink-11")}>
        {lines.map((l, i) => (
          <div key={i} className="truncate">
            <span className="mr-3 inline-block w-3 text-right text-ink-9">{i + 1}</span>
            {l}
          </div>
        ))}
      </pre>
    </div>
  );
}

/** A signed link opens the file; the same link edited gets nothing. */
export function HomeSigned() {
  return (
    <div className="flex gap-3">
      {[
        { ok: true, label: "200 · signed" },
        { ok: false, label: "401 · edited" },
      ].map((v) => (
        <div key={v.label} className="flex flex-col items-center gap-2">
          <div className="relative size-24 overflow-hidden rounded-[10px]">
            <Photo src="serum.webp" className={cn("size-full", !v.ok && "scale-110 blur-md brightness-50")} />
            {v.ok ? null : (
              <span className="absolute inset-0 grid place-items-center text-white">
                <SolarLock className="size-5" />
              </span>
            )}
          </div>
          <span className={cn("text-[10.5px] font-semibold", v.ok ? "text-ok" : "text-bad")}>{v.label}</span>
        </div>
      ))}
    </div>
  );
}

/** A private file: no public URL, its type checked from its bytes. */
export function HomePrivate() {
  return (
    <div className={cn(card, "flex w-[250px] items-center gap-3 p-3")}>
      <div className="relative size-16 shrink-0 overflow-hidden rounded-md">
        <Photo src="portrait-2.webp" className="size-full scale-110 blur-[6px] brightness-75" />
        <span className="absolute inset-0 grid place-items-center text-white">
          <SolarLock className="size-4" />
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-1 text-[10.5px] leading-4">
        <span className="truncate font-mono text-ink-12">private/ids/sam.jpg</span>
        <span className="text-ink-10">image/jpeg, from its bytes</span>
        <span className="text-ink-10">no public URL</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- security -- */

/** The customer's bucket, with their photos in it, as Openinary sees it. */
export function SecBucket() {
  return (
    <div className={cn(card, "w-[270px] overflow-hidden")}>
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="leading-4">
          <p className="font-mono text-[11px] text-ink-12">acme-media</p>
          <p className="text-[10px] text-ink-10">Cloudflare R2 · your account</p>
        </div>
        <span className="rounded-full bg-ok-bg px-2 py-0.5 text-[10px] text-ok">Connected</span>
      </div>
      <div className="grid grid-cols-3 gap-1 px-3">
        {["handbag.webp", "dish.webp", "vases.webp", "lobby.webp", "serum.webp", "portrait-2.webp"].map((s) => (
          <Photo key={s} src={s} className="aspect-square w-full rounded-[5px] bg-white" />
        ))}
      </div>
      <p className="px-3 py-2.5 text-[10.5px] text-ink-10">Originals stay here. Nothing is copied.</p>
    </div>
  );
}

/** Two uploads: a real photo goes in, an HTML page named .jpg does not. */
export function SecUpload() {
  return (
    <div className={cn(card, "w-[270px] divide-y-[0.5px] divide-ink-12/[0.06]")}>
      <div className="flex items-center gap-2.5 p-3">
        <Photo src="lobby.webp" className="size-10 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1 text-[10.5px] leading-4">
          <p className="truncate font-mono text-ink-12">lobby.jpg</p>
          <p className="text-ink-10">bytes say JPEG</p>
        </div>
        <span className="text-[10.5px] font-semibold text-ok">Stored</span>
      </div>
      <div className="flex items-center gap-2.5 p-3">
        <div className={cn(mono, "grid size-10 shrink-0 place-items-center rounded-md bg-bad-bg text-[8px] text-bad")}>&lt;html&gt;</div>
        <div className="min-w-0 flex-1 text-[10.5px] leading-4">
          <p className="truncate font-mono text-ink-12">invoice.jpg</p>
          <p className="text-ink-10">bytes say HTML</p>
        </div>
        <span className="text-[10.5px] font-semibold text-bad">Rejected</span>
      </div>
    </div>
  );
}

/** An API key as you copy it, and as the database keeps it. */
export function SecKeys() {
  return (
    <div className="flex w-[260px] flex-col items-center gap-2">
      <div className={cn(card, "flex w-full items-center gap-2.5 px-3 py-2.5")}>
        <SolarKey className="size-4 shrink-0 text-brand-strong" />
        <span className={cn(mono, "truncate text-ink-12")}>Xk4f9a2dLq7…c21e</span>
        <span className="ml-auto text-[10px] text-ink-10">shown once</span>
      </div>
      <span className="text-[10px] text-ink-9">↓ stored as</span>
      <div className={cn(card, "flex w-full items-center gap-2.5 px-3 py-2.5")}>
        <SolarLock className="size-4 shrink-0 text-ink-10" />
        <span className={cn(mono, "truncate text-ink-10")}>9c1e7b0f5a…a04d</span>
        <span className="ml-auto text-[10px] text-ink-10">hash</span>
      </div>
    </div>
  );
}

/** The one variable, and the three events it stops. */
export function SecTelemetry() {
  return (
    <div className={cn(card, "w-[270px] overflow-hidden")}>
      <div className="flex items-center justify-between border-b-[0.5px] border-ink-12/[0.06] px-3 py-2.5">
        <span className={cn(mono, "text-ink-12")}>OPENINARY_TELEMETRY=false</span>
        <span className="flex h-4 w-7 items-center rounded-full bg-ink-12/10 px-0.5">
          <span className="size-3 rounded-full bg-ink-10" />
        </span>
      </div>
      {["instance_started", "daily_heartbeat", "onboarding_completed"].map((e) => (
        <div key={e} className="flex items-center justify-between px-3 py-2 text-[10.5px] leading-none">
          <span className={cn(mono, "text-ink-10 line-through decoration-ink-12/30")}>{e}</span>
          <span className="text-ink-9">not sent</span>
        </div>
      ))}
    </div>
  );
}
