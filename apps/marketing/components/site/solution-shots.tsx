/* eslint-disable @next/next/no-img-element -- small static photos from /public, sized by their attributes */
import { Window } from "@/components/site/ui";
import { cn } from "@/lib/utils";

/**
 * The hero of each /solutions page: the reader's own world, with real photos
 * (Unsplash licence, in /public/solutions) where a picture helps. Every name,
 * price and number is a plausible example, not a customer.
 */

const mono = "font-mono text-[11.5px] leading-[19px]";

export function Photo({ src, className }: { src: string; className?: string }) {
  return <img src={`/solutions/${src}`} alt="" loading="lazy" decoding="async" className={cn("block object-cover", className)} />;
}

/** A browser window with an address bar, for a site somebody runs. */
function Browser({ url, className, children }: { url: string; className?: string; children: React.ReactNode }) {
  return (
    <Window className={className}>
      <div className="flex h-8 items-center gap-3 border-b-[0.5px] border-rule px-3">
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-2 rounded-full bg-ink-12/12" />
          ))}
        </span>
        <span className="flex-1 truncate rounded-md bg-ink-12/[0.04] px-2.5 py-0.5 text-center text-[10.5px] text-ink-10">{url}</span>
        <span className="w-8" />
      </div>
      {children}
    </Window>
  );
}

export function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md bg-black/55 px-2 py-1 font-mono text-[10px] leading-none text-white backdrop-blur-sm", className)}>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------ developers -- */

/** Claude Code doing the integration through the Openinary MCP server. */
export function DevelopersShot() {
  return (
    <div className="mx-auto grid max-w-[920px] items-center gap-4 md:grid-cols-[1.5fr_1fr]">
      <Window innerClassName="bg-well">
        <div className="flex h-8 items-center justify-between px-3.5 font-mono text-[11px] text-ink-10">
          <span>claude · ~/acme-app</span>
          <span className="text-[#d97757]">● MCP openinary</span>
        </div>
        <div className={cn(mono, "space-y-3 px-3.5 pb-4")}>
          <p className="rounded-md bg-ink-12/[0.04] px-2.5 py-1.5 text-ink-12">
            <span className="text-ink-9">&gt; </span>Show each user&apos;s photo as a round avatar, cropped on the face
          </p>
          <div>
            <p className="text-ink-12">
              <span className="text-[#d97757]">●</span> openinary · upload_file
            </p>
            <p className="pl-4 text-ink-10">⎿ users/leo.jpg · 412 KB · image/jpeg</p>
          </div>
          <div>
            <p className="text-ink-12">
              <span className="text-[#d97757]">●</span> Update(components/avatar.tsx)
            </p>
            <div className="mt-1 ml-4 rounded-md bg-ok-bg/60 px-2.5 py-1.5 text-ink-11">
              <span className="text-ok">+ </span>src=&#123;`$&#123;cdn&#125;/
              <span className="text-brand-strong">w_160,h_160,c_fill,g_face,r_max</span>/$&#123;user.photo&#125;`&#125;
            </div>
          </div>
          <p className="text-ink-11">
            <span className="text-[#d97757]">●</span> Done. Avatars are 160 px circles, served as AVIF.
          </p>
        </div>
      </Window>
      <Window>
        <div className="relative">
          <Photo src="portrait-1.webp" className="aspect-[4/5] w-full opacity-40" />
          <div className="absolute inset-0 grid place-items-center">
            <div className="relative">
              <Photo src="portrait-1.webp" className="size-28 rounded-full object-[50%_30%] shadow-[0_0_0_3px_#4d6cf3,0_12px_30px_rgb(0_0_0/0.6)]" />
              <Chip className="absolute -right-6 -bottom-2">160 × 160</Chip>
            </div>
          </div>
          <div className="absolute inset-x-3 bottom-3 flex justify-between">
            <Chip>412 KB → 6.1 KB</Chip>
            <Chip>image/avif</Chip>
          </div>
        </div>
      </Window>
    </div>
  );
}

/* ------------------------------------------------------------- ecommerce -- */

const products = [
  { src: "handbag.webp", name: "Tan leather satchel", price: "€189" },
  { src: "serum.webp", name: "Amber face serum", price: "€34" },
  { src: "vase.webp", name: "Chalk vase", price: "€58" },
];

/** A storefront and its phone view, every size from one upload per photo. */
export function EcommerceShot() {
  return (
    <div className="relative mx-auto max-w-[860px] pb-14">
      <Browser url="maison-alba.shop/new-in">
        <div className="grid grid-cols-3 gap-3 p-4">
          {products.map((p, i) => (
            <div key={p.src}>
              <div className="relative overflow-hidden rounded-lg bg-white">
                <Photo src={p.src} className="aspect-square w-full" />
                {i === 0 ? <Chip className="absolute top-2 left-2">w_400,c_pad,b_auto</Chip> : null}
              </div>
              <p className="mt-2 text-[12px] text-ink-12">{p.name}</p>
              <p className="text-[11px] text-ink-10">{p.price}</p>
            </div>
          ))}
        </div>
      </Browser>
      <Window className="absolute -right-3 bottom-0 w-[21%] min-w-[130px] md:-right-12">
        <div className="relative">
          <Photo src="handbag.webp" className="aspect-[3/4] w-full bg-white" />
          <Chip className="absolute top-2 left-2">dpr_2,f_auto</Chip>
        </div>
        <div className="flex items-center justify-between px-3 py-2.5">
          <div>
            <p className="text-[11px] text-ink-12">Tan leather satchel</p>
            <p className="text-[10px] text-ink-10">€189</p>
          </div>
          <span className="rounded-md bg-ink-12 px-2 py-1 text-[10px] font-medium text-page">Add</span>
        </div>
      </Window>
      <div className="absolute bottom-0 left-4 flex flex-wrap gap-2">
        <Chip>AVIF · 38 KB, from 2.4 MB</Chip>
        <Chip>one upload, 3 sizes</Chip>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- agencies -- */

const clients = [
  { url: "trattoria-luce.it", photo: "dish.webp", name: "Trattoria Luce", bucket: "luce-media", provider: "R2" },
  { url: "hotel-nord.co", photo: "lobby.webp", name: "Hôtel Nord", bucket: "nord-assets", provider: "S3" },
  { url: "atelier-terre.fr", photo: "vases.webp", name: "Atelier Terre", bucket: "terre-shop", provider: "B2" },
];

/** Three client sites, each served from the client's own bucket. */
export function AgenciesShot() {
  return (
    <div className="mx-auto grid max-w-[960px] gap-3 md:grid-cols-3">
      {clients.map((c) => (
        <Browser key={c.url} url={c.url}>
          <div className="relative">
            <Photo src={c.photo} className="aspect-[4/3] w-full" />
            <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-transparent" />
            <p className="absolute bottom-3 left-3 text-[15px] font-medium tracking-[-0.02em] text-white">{c.name}</p>
          </div>
          <div className="flex items-center justify-between px-3 py-2.5 text-[11px]">
            <span className="font-mono text-ink-11">{c.bucket}</span>
            <span className="rounded bg-ink-12/[0.06] px-1.5 py-0.5 text-[10px] text-ink-10">{c.provider} · client&apos;s bucket</span>
          </div>
        </Browser>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- startups -- */

/** A young product with real photos, and the bill it runs on. */
export function StartupsShot({ rival, ours }: { rival: { plan: string; usd: string }; ours: { plan: string; usd: string } }) {
  return (
    <div className="relative mx-auto max-w-[860px] pb-12">
      <Browser url="app.tablo.club/tonight">
        <div className="grid grid-cols-[1fr_1.3fr] gap-4 p-4">
          <Photo src="dish.webp" className="aspect-square w-full rounded-lg" />
          <div className="flex flex-col">
            <p className="text-[11px] text-ink-10">Tablo · supper clubs near you</p>
            <p className="mt-1 text-[18px] leading-6 tracking-[-0.02em] text-ink-12">Thursday tasting menu, 8 seats left</p>
            <div className="mt-4 flex items-center">
              {["portrait-1.webp", "portrait-2.webp"].map((s) => (
                <Photo key={s} src={s} className="-mr-2 size-9 rounded-full object-[50%_30%] ring-2 ring-page" />
              ))}
              <span className="grid size-9 place-items-center rounded-full bg-ink-3 text-[11px] text-ink-11 ring-2 ring-page">+14</span>
              <span className="ml-4 text-[11px] text-ink-10">going</span>
            </div>
            <span className="mt-auto w-fit rounded-md bg-ink-12 px-3 py-1.5 text-[11px] font-medium text-page">Book a seat</span>
          </div>
        </div>
      </Browser>
      <Window className="absolute right-4 -bottom-1 w-[min(320px,80%)] md:-right-6">
        <div className="px-4 pt-3 pb-1 text-[11px] text-ink-10">This month, same usage</div>
        <div className="grid grid-cols-2">
          <div className="border-r-[0.5px] border-rule px-4 pt-1 pb-3">
            <p className="text-[11px] text-ink-10">Cloudinary {rival.plan}</p>
            <p className="mt-1 text-[24px] leading-none tracking-[-0.04em] text-ink-10 line-through decoration-1">{rival.usd}</p>
          </div>
          <div className="px-4 pt-1 pb-3">
            <p className="text-[11px] text-ink-12">Openinary {ours.plan}</p>
            <p className="mt-1 text-[24px] leading-none tracking-[-0.04em] text-ink-12">{ours.usd}</p>
          </div>
        </div>
      </Window>
    </div>
  );
}
