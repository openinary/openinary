"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";

const jobs = [
  {
    label: "Image",
    url: ["/t/", "w_600,ar_1:1,c_fill,g_auto,f_auto", "/products/handbag.webp"],
    steps: [
      ["Read the original", "Your bucket, over S3"],
      ["Find the subject, crop, resize", "libvips"],
      ["Encode AVIF, WebP and JPEG, keep the lightest", "libvips"],
      ["Keep it for the next visitor", "Edge cache"],
    ],
  },
  {
    label: "Video",
    url: ["/t/", "w_720,so_2,eo_6,f_mp4", "/videos/launch.mp4"],
    steps: [
      ["Read the original", "Your bucket, over S3"],
      ["Queue the job, say when it's ready", "Job queue"],
      ["Trim, resize, encode", "FFmpeg"],
      ["Keep it for the next visitor", "Edge cache"],
    ],
  },
  {
    label: "Watermark",
    url: ["/t/", "w_1200,l_logo.png,lw_160,lg_southeast", "/places/lobby.webp"],
    steps: [
      ["Read the photo and the logo", "Your bucket, over S3"],
      ["Resize both, place the logo", "libvips"],
      ["Encode at the right quality", "libvips"],
      ["Keep it for the next visitor", "Edge cache"],
    ],
  },
] as const;

/** One URL in, and which engine does each part of the work. */
export function Engine() {
  const [job, setJob] = useState<(typeof jobs)[number]>(jobs[0]);
  return (
    <div className="overflow-hidden rounded-[14px] bg-surface shadow-[inset_0_0_0_0.5px_var(--hair)] ring-1 ring-hair">
      <div className="flex items-center gap-1.5 border-b-[0.5px] border-hair p-3" role="group" aria-label="Example">
        {jobs.map((j) => (
          <button key={j.label} type="button" aria-pressed={j === job} onClick={() => setJob(j)} className="choice h-8 px-3 text-[13px]">
            {j.label}
          </button>
        ))}
      </div>
      <p className="min-h-[96px] border-b-[0.5px] border-hair px-5 py-6 font-mono text-[13px] leading-6 break-all text-ink-10">
        {job.url[0]}
        <span className="text-brand-strong">{job.url[1]}</span>
        {job.url[2]}
      </p>
      <ol>
        {job.steps.map(([what, who], i) => (
          <li key={what} className={cn("grid grid-cols-[24px_1fr] gap-x-3 px-5 py-4 text-[14px] leading-5 sm:grid-cols-[24px_1fr_auto]", i > 0 && "border-t-[0.5px] border-hair")}>
            <span className="font-mono text-[12px] text-ink-10">{i + 1}</span>
            <span>{what}</span>
            <span className="font-mono text-[12px] text-ink-10 max-sm:col-start-2">{who}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
