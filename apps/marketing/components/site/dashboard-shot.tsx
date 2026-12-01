import { cn } from "@/lib/utils";

/**
 * Real captures of Openinary Cloud in both themes (1440 x 900 at 2x, resized
 * to 2400 wide), taken on a local test account with sample photos. The
 * Buckets page shows a sample list (the API answer staged at capture time):
 * the test account has one bucket and no real external connections. The page's
 * theme picks one, and only that one downloads.
 */
const shots = {
  assets: { light: "/product/dashboard-assets-light.webp", dark: "/product/dashboard-assets.webp", alt: "The Assets page of Openinary Cloud, a grid of uploaded photos" },
  buckets: {
    light: "/product/dashboard-buckets-light.webp",
    dark: "/product/dashboard-buckets.webp",
    alt: "The Buckets page of Openinary Cloud: buckets Openinary stores, next to buckets on Cloudflare R2, Amazon S3, Wasabi and Backblaze B2",
  },
  asset: {
    light: "/product/dashboard-asset-light.webp",
    dark: "/product/dashboard-asset.webp",
    alt: "An asset opened in Openinary Cloud, with its preview and delivery URL",
  },
};

export function DashboardShot({ page, className }: { page: keyof typeof shots; className?: string }) {
  const s = shots[page];
  // A CSS background, not two <img>: only the theme's own capture downloads.
  return (
    <div
      role="img"
      aria-label={s.alt}
      style={{ "--shot-light": `url(${s.light})`, "--shot-dark": `url(${s.dark})` } as React.CSSProperties}
      className={cn("aspect-[2400/1500] w-full bg-cover bg-top bg-[image:var(--shot-light)] dark:bg-[image:var(--shot-dark)]", className)}
    />
  );
}

/** The page's main shot under a hero: the dashboard, cropped and fading into the page. */
export function HeroShot({ page = "assets" }: { page?: keyof typeof shots }) {
  return (
    <div className="shell relative mt-16 aspect-[1200/640] overflow-hidden md:mt-[100px]">
      <div className="absolute inset-x-0 top-0 overflow-hidden rounded-t-[14px] shadow-[inset_0_0_0_0.5px_var(--hair),0_6px_8px_var(--raised-drop)]">
        <DashboardShot page={page} />
        <div aria-hidden className="pointer-events-none absolute inset-0 rounded-t-[14px] ring-[0.5px] ring-hair ring-inset" />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[41%] bg-linear-to-b from-page/0 via-page via-80% to-page" />
    </div>
  );
}
