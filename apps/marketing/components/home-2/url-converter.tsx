"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { convertCloudinaryUrl } from "@/lib/cloudinary-url";
import { DOCS_URL } from "@openinary/site";

const EXAMPLE = "https://res.cloudinary.com/acme/image/upload/w_800,c_fill,q_auto:good,f_auto/v1712345678/bags/satchel.jpg";

/** Paste a Cloudinary URL, get the Openinary one. All of it happens in the page. */
export function UrlConverter() {
  const [value, setValue] = useState(EXAMPLE);
  const [copied, setCopied] = useState(false);
  const result = convertCloudinaryUrl(value);

  async function copy(url: string) {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="rounded-[24px] bg-surface p-5 ring-1 ring-hair ring-inset sm:p-7">
      <label htmlFor="cloudinary-url" className="text-[14px] font-medium">
        Your Cloudinary URL
      </label>
      <textarea
        id="cloudinary-url"
        rows={2}
        value={value}
        spellCheck={false}
        onChange={(e) => setValue(e.target.value)}
        className="field mt-2.5 block h-auto w-full resize-none [field-sizing:content] min-h-[74px] px-4 py-3 font-mono text-[13px] leading-6 break-all max-sm:text-[16px]"
      />

      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="text-[14px] font-medium">On Openinary</p>
        {result.ok ? (
          <button type="button" onClick={() => copy(result.url)} className="btn btn-sm btn-secondary">
            {copied ? <Check aria-hidden className="size-3.5 text-ok" /> : <Copy aria-hidden className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        ) : null}
      </div>
      <div aria-live="polite">
        {result.ok ? (
          <>
            <p className="mt-2.5 rounded-lg bg-brand-500/12 shadow-[inset_0_0_0_0.5px_var(--brand)] px-4 py-3.5 font-mono text-[13px] leading-6 break-all text-ink-12">
              {result.url}
            </p>
            <dl className="mt-6 grid gap-6 text-[14px] leading-5 md:grid-cols-3">
              <Group title="Kept as is" tone="text-ok" items={result.kept.map((param) => ({ param }))} empty="Nothing to keep" />
              <Group title="Changed" tone="text-brand-strong" items={result.changed} empty="Nothing to change" />
              <Group title="Removed" tone="text-warn" items={result.removed} empty="Nothing lost" />
            </dl>
          </>
        ) : (
          <p className="mt-2.5 rounded-lg bg-well px-4 py-3.5 text-[14px] leading-6 text-ink-11">{result.error}</p>
        )}
      </div>
      <p className="mt-6 border-t-[0.5px] border-line pt-5 text-[13px] leading-5 text-ink-10">
        Your URL never leaves this page. Your files have to be copied first: the{" "}
        <a href={`${DOCS_URL}/migrate-from-cloudinary`} className="text-ink-12 underline underline-offset-4">
          migration script
        </a>{" "}
        does it and keeps the same paths.
      </p>
    </div>
  );
}

function Group({ title, tone, items, empty }: { title: string; tone: string; items: { param: string; note?: string }[]; empty: string }) {
  return (
    <div className="min-w-0">
      <dt className={`font-medium ${tone}`}>
        {title} {items.length ? `(${items.length})` : ""}
      </dt>
      <dd className="mt-2.5">
        {items.length ? (
          <ul className="flex flex-col gap-2.5">
            {items.map((i) => (
              <li key={i.param}>
                <code className="font-mono text-[13px] break-all text-ink-12">{i.param}</code>
                {i.note ? <span className="block text-[13px] text-ink-10">{i.note}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-ink-10">{empty}</span>
        )}
      </dd>
    </div>
  );
}
