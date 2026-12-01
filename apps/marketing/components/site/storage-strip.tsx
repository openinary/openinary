const providers = [
  { name: "Amazon S3", logo: "/storage/amazon-s3.svg", ratio: 424 / 512 },
  { name: "Cloudflare R2", logo: "/storage/cloudflare-r2.svg", ratio: 1059 / 479 },
  { name: "Google Cloud", logo: "/storage/google-cloud.svg", ratio: 1 },
  { name: "Backblaze", logo: "/storage/backblaze.svg", ratio: 1 },
  { name: "Wasabi", logo: "/storage/wasabi.svg", ratio: 1 },
  { name: "Scaleway", logo: "/storage/scaleway.svg", ratio: 1 },
  { name: "OVHcloud", logo: "/storage/ovhcloud.svg", ratio: 29 / 18 },
  { name: "Azure Blob", logo: "/storage/azure-blob.svg", ratio: 1 },
  { name: "Railway", logo: "/storage/railway.svg", ratio: 1 },
];

/** Wide marks get the same area as square ones, not the same height. */
const MARK = 22;
const height = (ratio: number) => (ratio > 1 ? Math.round(Math.sqrt((MARK * MARK) / ratio)) : MARK);

function Row({ hidden }: { hidden?: boolean }) {
  return (
    <ul
      aria-hidden={hidden || undefined}
      className="flex shrink-0 items-center gap-14 pr-14 motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-y-6 motion-reduce:[&:nth-child(2)]:hidden"
    >
      {providers.map((p) => (
        <li
          key={p.name}
          className="flex h-10 items-center gap-2.5 text-[17px] leading-6 font-medium tracking-[-0.015em] whitespace-nowrap text-ink-10"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.logo} alt="" style={{ height: height(p.ratio) }} className="w-auto opacity-60 brightness-0 dark:invert" />
          {p.name}
        </li>
      ))}
    </ul>
  );
}

/** Storage providers scrolling past, paused on hover. */
export function StorageStrip() {
  return (
    <div className="group shell mt-7 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_15%,black_85%,transparent)]">
      <div className="marquee flex w-max group-hover:[animation-play-state:paused] motion-reduce:w-full motion-reduce:flex-wrap motion-reduce:justify-center">
        <Row />
        <Row hidden />
      </div>
    </div>
  );
}
