"use client";

/* eslint-disable @next/next/no-img-element -- object URLs drawn by the page */
import { useEffect, useState } from "react";

import { useRendered } from "@/lib/render-photo";
import { plain, size, type Spec } from "@/lib/demo-media";
import { cn } from "@/lib/utils";

const cuts: { label: string; spec: Spec }[] = [
  { label: "Card", spec: { ...plain, w: 400, h: 400 } },
  { label: "Page", spec: { ...plain, w: 1200 } },
  { label: "Story", spec: { ...plain, w: 540, h: 960 } },
];

/** The shortest version of the playground: one photo in, three files out, weighed for real. */
export function PhotoDrop() {
  const [image, setImage] = useState({ name: "handbag.webp", src: "/solutions/handbag.webp", bytes: 113780 });
  const [over, setOver] = useState(false);
  useEffect(() => () => URL.revokeObjectURL(image.src), [image.src]);
  const add = (file?: File) => {
    if (file && /^image\/(jpeg|png|webp|avif|gif)$/.test(file.type)) setImage({ name: file.name, src: URL.createObjectURL(file), bytes: file.size });
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files[0]);
      }}
      className={cn("rounded-[14px] bg-surface p-4 ring-1 ring-hair transition-shadow sm:p-5", over && "ring-2 ring-brand-500")}
    >
      <div className="flex items-center gap-4">
        <img src={image.src} alt="" className="size-14 shrink-0 rounded-lg bg-white object-cover" />
        <p className="min-w-0 flex-1 text-[14px] leading-5">
          <span className="block truncate font-medium">{image.name}</span>
          <span className="text-ink-10">{size(image.bytes)}, the original</span>
        </p>
        <label className="btn btn-secondary shrink-0 cursor-pointer focus-within:ring-2 focus-within:ring-ring">
          Use your photo
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" onChange={(e) => add(e.target.files?.[0])} />
        </label>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-3">
        {cuts.map((c) => (
          <Cut key={c.label} {...c} src={image.src} from={image.bytes} />
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-ink-10">Drop a file anywhere on this card. It&apos;s resized in your browser and never sent.</p>
    </div>
  );
}

function Cut({ label, spec, src, from }: { label: string; spec: Spec; src: string; from: number }) {
  const { result } = useRendered(src, spec);
  const saved = result ? Math.round((1 - result.bytes / from) * 100) : 0;
  return (
    <li className="min-w-0 rounded-[10px] bg-page p-3 shadow-[inset_0_0_0_0.5px_var(--hair)]">
      <div className="grid h-[150px] place-items-center sm:h-[190px]">{result ? <img src={result.src} alt={`${label} version`} className="max-h-[150px] max-w-full rounded-[5px] object-contain sm:max-h-[190px]" /> : null}</div>
      <p className="mt-3 text-[13px] leading-5 font-medium">{label}</p>
      <p className="text-[13px] leading-5 text-ink-10 tabular-nums">
        {result ? size(result.bytes) : "..."}
        {saved > 0 ? <span className="text-ok"> {saved}% lighter</span> : null}
      </p>
    </li>
  );
}
