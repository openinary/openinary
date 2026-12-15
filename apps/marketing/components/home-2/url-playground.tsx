"use client";

import { useState } from "react";

import { Photo } from "@/components/site/solution-shots";
import { cn } from "@/lib/utils";

const shapes = [
  { label: "Wide", t: "w_1200,ar_16:9,c_fill", css: "aspect-video w-full" },
  { label: "Square", t: "w_600,ar_1:1,c_fill", css: "aspect-square h-full" },
  { label: "Story", t: "w_540,ar_9:16,c_fill", css: "aspect-[9/16] h-full" },
];
const effects = [
  { label: "None", t: "", css: "" },
  { label: "Grayscale", t: "e_grayscale", css: "grayscale" },
  { label: "Blur", t: "e_blur:400", css: "blur-[6px]" },
];
const corners = [
  { label: "Straight", t: "", css: "" },
  { label: "Rounded", t: "r_40", css: "rounded-[24px]" },
];

/** Pick a look, read the URL that makes it. The preview is drawn in CSS, so it answers at once. */
export function UrlPlayground() {
  const [shape, setShape] = useState(shapes[0]!);
  const [effect, setEffect] = useState(effects[0]!);
  const [corner, setCorner] = useState(corners[0]!);
  const transform = [shape.t, corner.t, effect.t, "f_auto"].filter(Boolean).join(",");

  return (
    <div className="grid overflow-hidden rounded-[24px] bg-surface ring-1 ring-hair lg:grid-cols-[320px_1fr]">
      <div className="flex flex-col gap-7 p-6 sm:p-8">
        <Choice legend="Shape" options={shapes} value={shape} onPick={setShape} />
        <Choice legend="Corners" options={corners} value={corner} onPick={setCorner} />
        <Choice legend="Effect" options={effects} value={effect} onPick={setEffect} />
      </div>
      <div className="stage flex min-w-0 flex-col justify-between gap-8 p-5 sm:p-8">
        <div className="grid h-[240px] place-items-center sm:h-[340px]">
          <div className={cn("max-h-full max-w-[560px] overflow-hidden", shape.css, corner.css)}>
            <Photo src="lobby.webp" className={cn("size-full transition-[filter] duration-200", effect.css)} />
          </div>
        </div>
        <p aria-live="polite" className="rounded-[10px] bg-panel px-4 py-3 font-mono text-[13px] leading-6 break-all text-ink-12 shadow-(--ill-shadow)">
          /t/<span className="text-brand-strong">{transform}</span>/lobby.jpg
        </p>
      </div>
    </div>
  );
}

type Option = { label: string; t: string; css: string };

function Choice({ legend, options, value, onPick }: { legend: string; options: Option[]; value: Option; onPick: (o: Option) => void }) {
  return (
    <fieldset>
      <legend className="text-[14px] font-medium">{legend}</legend>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.label} type="button" aria-pressed={o === value} onClick={() => onPick(o)} className="choice h-9 px-3 text-[13px]">
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
