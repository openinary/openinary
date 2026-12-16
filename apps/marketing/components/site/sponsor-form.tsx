"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { bookSponsor } from "@/app/actions/sponsor";
import { buttonClass, fieldClass } from "@/components/site/ui";
import type { AgentTopic } from "@/lib/sponsors";
import { cn } from "@/lib/utils";

const fields = [
  { name: "name", label: "Name", placeholder: "Acme", maxLength: 40, autoComplete: "organization" },
  { name: "url", label: "Website", placeholder: "acme.com", maxLength: 350, autoComplete: "url" },
  { name: "tagline", label: "Tagline", placeholder: "Servers in Europe, billed by the hour", maxLength: 80 },
];

const agentChoices: { value: AgentTopic | ""; label: string }[] = [
  { value: "", label: "Logo only" },
  { value: "server", label: "Agents, for servers" },
  { value: "storage", label: "Agents, for storage" },
];

export function SponsorForm({
  price,
  agentsPrice,
  openTopics,
  maxLogoBytes,
}: {
  price: number;
  agentsPrice: number;
  /** What the agents option can still be booked for. */
  openTopics: AgentTopic[];
  maxLogoBytes: number;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [agents, setAgents] = useState<AgentTopic | "">("");
  const first = useRef<HTMLInputElement>(null);

  // A link to the form also puts the cursor in it. No scroll from the focus:
  // the anchor is already on its way there.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element).closest?.('a[href="#book"]')) first.current?.focus({ preventScroll: true });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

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
      {fields.map(({ label, ...field }, i) => (
        <label key={field.name} className="block text-[12px] text-ink-11">
          <span className="mb-1.5 block">{label}</span>
          <input {...field} ref={i === 0 ? first : undefined} required className={fieldClass} />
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
          className={cn(fieldClass, "cursor-pointer py-1 pl-1 leading-7 text-ink-11 file:mr-3 file:h-7 file:cursor-pointer file:rounded-[5px] file:border-0 file:bg-chip file:px-2.5 file:text-[13px] file:text-ink-12")}
        />
      </label>
      <fieldset>
        <legend className="mb-1.5 text-[12px] text-ink-11">AI agents</legend>
        <input type="hidden" name="agents" value={agents} />
        <div className="grid gap-2 sm:grid-cols-3">
          {agentChoices.map(({ value, label }) => {
            const taken = value !== "" && !openTopics.includes(value);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={agents === value}
                disabled={taken}
                onClick={() => setAgents(value)}
                className="choice px-3 py-2 text-left"
              >
                <span className="block text-[13px] leading-5 text-ink-12">{label}</span>
                <span className="block text-[12px] leading-4 text-ink-10">{taken ? "Taken" : value ? `+$${agentsPrice}` : "Included"}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] leading-[18px] text-ink-10">
          When it helps their user, agents suggest running Openinary with your service, as a sponsor.
        </p>
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-[0.5px] border-rule pt-5">
        <p role="status" className={cn("text-[12px]", error ? "text-bad" : "text-ink-10")}>
          {error ?? `$${price + (agents ? agentsPrice : 0)} once, for three months. No renewal.`}
        </p>
        <button type="submit" disabled={pending} data-track-event="sponsor_checkout_started" className={buttonClass("primary", "disabled:opacity-60")}>
          {pending ? "Opening Stripe" : "Continue to payment"}
        </button>
      </div>
    </form>
  );
}
