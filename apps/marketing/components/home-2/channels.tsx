import { Chip, Photo } from "@/components/site/solution-shots";
import { SolarPlay } from "@/components/site/solar";
import { Body, H3 } from "@/components/site/ui";
import { ChannelRail } from "./channel-rail";
import { Bars, Figure, Glow, Heading, Section } from "./kit";

const buckets = [
  ["Amazon S3", "amazon-s3"],
  ["Cloudflare R2", "cloudflare-r2"],
  ["Google Cloud", "google-cloud"],
  ["Backblaze", "backblaze"],
  ["Wasabi", "wasabi"],
  ["Scaleway", "scaleway"],
] as const;

/** Measured on public/solutions/handbag.webp at 800 px, with the engine's default quality per format (JPEG 90, WebP 85, AVIF 80). */
export function WeightFigure() {
  return (
    <Figure
      label="/t/w_800,f_auto/satchel.jpg"
      value="39 KB"
      unit="instead of 78 KB, for the same photo"
      chip="50% lighter"
    >
      <div className="grid items-center gap-6 sm:grid-cols-[112px_1fr]">
        <Photo src="handbag.webp" className="aspect-square w-28 rounded-xl bg-white max-sm:hidden" />
        <Bars
          rows={[
            { label: "JPEG", value: 78, text: "78 KB" },
            { label: "AVIF", value: 46, text: "46 KB" },
            { label: "WebP", value: 39, text: "39 KB", best: true },
          ]}
        />
      </div>
    </Figure>
  );
}

const crops = [
  ["aspect-square", "1:1", "Card"],
  ["aspect-[4/5]", "4:5", "Feed"],
  ["aspect-[9/16]", "9:16", "Story"],
];

/** The original with the part g_auto keeps marked on it, then what each page gets. */
export function CropFigure() {
  return (
    <Figure label="uploads/lobby.jpg" value="1 upload" unit="for every size your design asks for" chip="g_auto">
      <div className="relative overflow-hidden rounded-[10px]">
        <Photo src="lobby.webp" className="aspect-[16/8] w-full" />
        <span aria-hidden className="absolute inset-0 bg-black/45 [clip-path:polygon(0_0,100%_0,100%_100%,0_100%,0_0,34%_14%,34%_94%,82%_94%,82%_14%,34%_14%)]" />
        <span aria-hidden className="absolute top-[14%] right-[18%] bottom-[6%] left-[34%]">
          {["top-0 left-0 border-t-2 border-l-2", "top-0 right-0 border-t-2 border-r-2", "bottom-0 left-0 border-b-2 border-l-2", "right-0 bottom-0 border-r-2 border-b-2"].map((c) => (
            <i key={c} className={`absolute size-3 border-white ${c}`} />
          ))}
        </span>
      </div>
      <div className="mt-3 flex h-[112px] items-end justify-between gap-3">
        {crops.map(([ratio, label, use]) => (
          <div key={label} className="flex h-full flex-1 items-end gap-2">
            <Photo src="lobby.webp" className={`${ratio} ${label === "1:1" ? "h-[68px]" : label === "4:5" ? "h-[88px]" : "h-full"} rounded-md object-[60%_50%]`} />
            <p className="text-[11px] leading-[15px] text-ink-10 max-sm:hidden">
              <span className="text-ink-12">{use}</span>
              <br />
              <span className="font-mono text-[10px]">{label}</span>
            </p>
          </div>
        ))}
      </div>
    </Figure>
  );
}

/** The trimmer of the dashboard, with ten seconds kept. */
function TrimFigure() {
  const frames = ["0%", "12%", "26%", "38%", "50%", "62%", "74%", "86%", "94%", "100%"];
  return (
    <Figure label="/t/w_720,so_2,eo_12/tasting.mp4" value="10 s" unit="cut from a 48 second clip">
      <div className="relative overflow-hidden rounded-[10px]">
        <Photo src="dish.webp" className="aspect-[16/8] w-full" />
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
            <SolarPlay className="size-4" />
          </span>
        </span>
        <Chip className="absolute bottom-2 left-2">0:02.0 / 0:48</Chip>
      </div>
      <div className="relative mt-3 flex h-10 overflow-hidden rounded-[6px]" aria-hidden>
        {frames.map((x) => (
          <span key={x} className="flex-1 bg-cover" style={{ backgroundImage: "url(/solutions/dish.webp)", backgroundPosition: `${x} 50%` }} />
        ))}
        <span className="absolute inset-y-0 left-0 w-[4%] bg-panel/75" />
        <span className="absolute inset-y-0 right-0 left-[26%] bg-panel/75" />
        <span className="absolute inset-y-0 left-[4%] w-[22%] rounded-[6px] border-2 border-brand-500">
          <i className="absolute inset-y-0 left-0 w-1.5 bg-brand-500" />
          <i className="absolute inset-y-0 right-0 w-1.5 bg-brand-500" />
        </span>
      </div>
      <p className="mt-2 flex justify-between font-mono text-[10.5px] leading-4 text-ink-10">
        <span>so_2</span>
        <span>eo_12</span>
        <span>202, ready in 14 s</span>
      </p>
    </Figure>
  );
}

const blocks = [
  {
    id: "weight",
    label: "Weight",
    title: "Halve the weight of a photo",
    body: "Add f_auto and each visitor gets the lightest file their browser can open. Nothing to export, nothing to re-upload.",
    figure: <WeightFigure />,
  },
  {
    id: "sizes",
    label: "Sizes",
    title: "Get every size from one upload",
    body: "Write the width and the ratio in the URL. The crop follows the subject, so you stop asking design for five exports.",
    figure: <CropFigure />,
  },
  {
    id: "video",
    label: "Video",
    title: "Trim a video without an editor",
    body: "Cut, resize and pull a thumbnail from the link. The encode runs in the background and tells you when it will be ready.",
    figure: <TrimFigure />,
  },
  {
    id: "delivery",
    label: "Delivery",
    title: "Serve it from next door",
    body: "The first request makes the file. Every one after comes from the edge cache, close to the visitor. You set up nothing.",
    figure: (
      <Figure label="/t/w_1200,f_auto/lobby.jpg" value="9 ms" unit="from the cache, in this example" chip={<span className="text-ok">HIT</span>}>
        <div className="flex h-[110px] items-end gap-1.5" aria-hidden>
          {[100, 6, 5, 7, 5, 6, 5, 5, 6, 5, 7, 5].map((h, i) => (
            <span key={i} style={{ height: `${h}%` }} className={`flex-1 rounded-t-[3px] ${i ? "bg-brand-500" : "bg-ink-12/30"}`} />
          ))}
        </div>
        <p className="mt-3 flex justify-between text-[13px] text-ink-11">
          <span>First request, 212 ms</span>
          <span>Every one after</span>
        </p>
      </Figure>
    ),
  },
  {
    id: "storage",
    label: "Storage",
    title: "Keep your files where they are",
    body: "Connect the bucket you already pay for. Openinary reads it in place, so your originals stay yours, with or without us.",
    figure: (
      <Figure label="Settings / Buckets" value="0 files" unit="to move when you connect your bucket">
        <ul className="grid grid-cols-2 gap-2.5">
          {buckets.map(([name, file]) => (
            <li key={file} className="flex items-center gap-2.5 rounded-lg bg-ink-12/[0.06] px-3 py-2.5 text-[13px] text-ink-12">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/storage/${file}.svg`} alt="" className="h-4 w-5 object-contain brightness-0 dark:invert" />
              {name}
            </li>
          ))}
        </ul>
      </Figure>
    ),
  },
  {
    id: "uploads",
    label: "Uploads",
    title: "Drop an uploader into your app",
    body: "A React component with progress and retries. Files go straight from the browser to the bucket and never cross your server.",
    figure: (
      <Figure label="<FileUploader />" value="0 bytes" unit="through your own server" chip="React">
        <ul className="flex flex-col gap-4">
          {[
            ["portrait-1.webp", "sam.jpg", 100],
            ["serum.webp", "serum-30ml.jpg", 100],
            ["vase.webp", "vase-chalk.jpg", 64],
          ].map(([src, name, value]) => (
            <li key={name} className="flex items-center gap-3">
              <Photo src={src as string} className="size-10 rounded-lg bg-white" />
              <div className="flex-1">
                <p className="flex justify-between text-[13px] leading-5">
                  <span>{name}</span>
                  <span className={value === 100 ? "text-ok" : "text-ink-11"}>{value === 100 ? "Done" : `${value}%`}</span>
                </p>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink-12/10">
                  <span className="block h-full rounded-full bg-brand-500" style={{ width: `${value}%` }} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </Figure>
    ),
  },
];

const rail = blocks.map(({ id, label }) => ({ id, label }));

/** Six jobs, six figures: the rail on the left follows the reader down. */
export function Channels() {
  return (
    <Section id="product">
      <Heading title="Everything your media needs," muted="from one URL" lead="You change the link, the file changes. No build step, no plugin, no second tool for video." />
      <div className="mt-14 grid gap-10 lg:grid-cols-[180px_1fr] lg:gap-14">
        <ChannelRail items={rail} />
        <div className="flex min-w-0 flex-col gap-16 md:gap-24">
          {blocks.map((b) => (
            <article key={b.id} id={b.id} className="scroll-mt-24">
              <Glow className="min-h-[340px] md:min-h-[440px]">{b.figure}</Glow>
              <div className="mt-[18px] grid gap-1.5 md:grid-cols-2 md:gap-10">
                <H3>{b.title}</H3>
                <Body>{b.body}</Body>
              </div>
            </article>
          ))}
        </div>
      </div>
    </Section>
  );
}
