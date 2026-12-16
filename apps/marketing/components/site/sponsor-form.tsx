"use client";

import { useState, useTransition } from "react";

import { bookSponsor } from "@/app/actions/sponsor";
import { buttonClass, fieldClass } from "@/components/site/ui";
import { cn } from "@/lib/utils";

const fields = [
  { name: "name", label: "Name", placeholder: "Acme", maxLength: 40, autoComplete: "organization" },
  { name: "url", label: "Website", placeholder: "acme.com", maxLength: 350, autoComplete: "url" },
  { name: "tagline", label: "Tagline", placeholder: "Servers in Europe, billed by the hour", maxLength: 80 },
];

export function SponsorForm({ price, maxLogoBytes }: { price: number; maxLogoBytes: number }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <form
      // Not `action`: React would empty the fields when the server refuses one.
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        start(async () => {
          const result = await bookSponsor(form).catch(() => ({ error: "That didn't go through. Try again in a moment." }));
          if ("url" in result) location.assign(result.url);
          else setError(result.error);
        });
      }}
      className="grid gap-5 rounded-lg bg-tile p-5 md:p-7"
    >
      {fields.map(({ label, ...field }) => (
        <label key={field.name} className="block text-[12px] text-ink-11">
          <span className="mb-1.5 block">{label}</span>
          <input {...field} required className={fieldClass} />
        </label>
      ))}
      <label className="block text-[12px] text-ink-11">
        <span className="mb-1.5 block">Square logo, PNG or JPEG, {maxLogoBytes / 1024} KB at most</span>
        <input
          name="logo"
          type="file"
          accept="image/png,image/jpeg"
          required
          onChange={(e) =>
            e.target.setCustomValidity((e.target.files?.[0]?.size ?? 0) > maxLogoBytes ? `Choose a logo of ${maxLogoBytes / 1024} KB or less.` : "")
          }
          className="block w-full text-[13px] text-ink-11 file:mr-3 file:h-8 file:cursor-pointer file:rounded-[7px] file:border-0 file:bg-chip file:px-3 file:text-[13px] file:text-ink-12"
        />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-[0.5px] border-rule pt-5">
        <p role="status" className={cn("text-[12px]", error ? "text-bad" : "text-ink-10")}>
          {error ?? `$${price} once, for three months. No renewal.`}
        </p>
        <button type="submit" disabled={pending} data-track-event="sponsor_checkout_started" className={buttonClass("primary", "disabled:opacity-60")}>
          {pending ? "Opening Stripe" : "Continue to payment"}
        </button>
      </div>
    </form>
  );
}
