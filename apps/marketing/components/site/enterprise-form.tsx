"use client";

import { ArrowRight, Building2, CheckCircle2, FileSignature, MoveRight, X } from "lucide-react";
import { useId, useRef, useState, useTransition } from "react";

import { submitEnterprise } from "@/app/actions/enterprise";
import { buttonClass, fieldClass, focusRing } from "@/components/site/ui";
import { cn } from "@/lib/utils";

/**
 * The business lead form. Lands in Attio through submitEnterprise; option
 * values are the ones the Attio columns already hold, so keep them as they
 * are. The topic has no column of its own: it travels at the top of the
 * message.
 */

export type Topic = "enterprise" | "licence" | "migration";

const topics: Record<Topic, { label: string; icon: typeof Building2; title: string; sub: string; placeholder: string }> = {
  enterprise: {
    label: "Enterprise",
    icon: Building2,
    title: "Openinary for your company",
    sub: "SSO, roles, a support SLA and volume rates, on your servers or on Cloud.",
    placeholder: "Who needs to sign it off, what you serve each month, and any deadline.",
  },
  licence: {
    label: "Commercial licence",
    icon: FileSignature,
    title: "A licence that fits your product",
    sub: "For products that ship Openinary to their own customers, or keep their changes private.",
    placeholder: "What you are building, and where Openinary runs in it.",
  },
  migration: {
    label: "Cloudinary migration",
    icon: MoveRight,
    title: "Move off Cloudinary, nothing goes dark",
    sub: "Originals copied to your bucket, URLs mapped, traffic switched page by page.",
    placeholder: "Roughly how many files, your Cloudinary plan, and when you want to be off it.",
  },
};

const teamSizes = [
  ["1-10", "1 to 10 people"],
  ["11-50", "11 to 50 people"],
  ["51-200", "51 to 200 people"],
  ["201+", "More than 200"],
];

const volumes = [
  ["<10k", "Under 10k transformations"],
  ["10k-100k", "10k to 100k"],
  ["100k-1m", "100k to 1M"],
  ["1m+", "More than 1M"],
];

function Label({ htmlFor, children, optional }: { htmlFor: string; children: string; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[12px] text-ink-11">
      {children}
      {optional ? <span className="text-ink-9"> (optional)</span> : null}
    </label>
  );
}

export function EnterpriseForm({ topic, onTopic }: { topic: Topic; onTopic: (t: Topic) => void }) {
  const [pending, start] = useTransition();
  const id = useId(); // several forms share the pricing page
  const [state, setState] = useState<{ done?: boolean; error?: string }>({});

  if (state.done) {
    return (
      <div className="flex min-h-[380px] flex-col items-center justify-center px-6 text-center">
        <span className="grid size-10 place-items-center rounded-full bg-ok-bg">
          <CheckCircle2 aria-hidden className="size-5 text-ok" />
        </span>
        <p className="mt-4 text-[17px] tracking-[-0.02em] text-ink-12">Thanks, it&apos;s with us.</p>
        <p className="mt-1.5 max-w-[340px] text-[13px] leading-5 text-ink-11">
          You&apos;ll get a reply by email from one of the people who build Openinary, with next steps for your{" "}
          {topics[topic].label.toLowerCase()}.
        </p>
      </div>
    );
  }

  return (
    <form
      action={(data) =>
        start(async () => {
          const res = await submitEnterprise(data);
          setState(res.success ? { done: true } : { error: res.error });
        })
      }
      className="grid gap-5 p-5 text-left md:p-7"
    >
      <fieldset>
        <legend className="mb-2 text-[12px] text-ink-11">What is it about?</legend>
        <input type="hidden" name="topic" value={topics[topic].label} />
        <div className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(topics) as Topic[]).map((t) => {
            const Icon = topics[t].icon;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={topic === t}
                onClick={() => onTopic(t)}
                className="choice flex items-center gap-2 px-3 py-2.5 text-left text-[13px]"
              >
                <Icon aria-hidden className={cn("size-4 shrink-0", topic === t ? "text-brand-strong" : "text-ink-9")} />
                {topics[t].label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${id}-email`}>Work email</Label>
          <input id={`${id}-email`} name="email" type="email" required autoFocus autoComplete="email" placeholder="jane@acme.com" className={fieldClass} />
        </div>
        <div>
          <Label htmlFor={`${id}-company`}>Company</Label>
          <input id={`${id}-company`} name="company" required autoComplete="organization" placeholder="Acme" className={fieldClass} />
        </div>
        <div>
          <Label htmlFor={`${id}-team`} optional>
            Team size
          </Label>
          <select id={`${id}-team`} name="teamSize" defaultValue="" className={fieldClass}>
            <option value="">Pick one</option>
            {teamSizes.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor={`${id}-volume`} optional>
            Monthly volume
          </Label>
          <select id={`${id}-volume`} name="monthlyVolume" defaultValue="" className={fieldClass}>
            <option value="">Pick one</option>
            {volumes.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <Label htmlFor={`${id}-message`} optional>
          Anything we should know?
        </Label>
        <textarea
          id={`${id}-message`}
          name="message"
          rows={4}
          placeholder={topics[topic].placeholder}
          className={cn(fieldClass, "h-auto resize-none py-2.5 leading-5")}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t-[0.5px] border-rule pt-5">
        <p role="status" className={cn("text-[12px]", state.error ? "text-bad" : "text-ink-10")}>
          {state.error ?? "A reply by email, from a person."}
        </p>
        <button
          type="submit"
          disabled={pending}
          data-track-event="enterprise_submitted"
          data-track-prop-topic={topic}
          className={buttonClass("primary", "disabled:opacity-60")}
        >
          {pending ? "Sending" : "Send"}
          {pending ? null : <ArrowRight aria-hidden className="size-3.5" />}
        </button>
      </div>
    </form>
  );
}

/**
 * A button that opens the business form in a modal, on the topic it was
 * opened from. Native <dialog>: focus trapping, Escape and the top layer come
 * from the browser; it fades and lifts in (`.talk-dialog` in styles/index.css).
 */
export function TalkToUs({
  location,
  topic: initial = "enterprise",
  className,
  children = "Talk to us",
}: {
  location: string;
  topic?: Topic;
  className?: string;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [topic, setTopic] = useState<Topic>(initial);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setTopic(initial);
          ref.current?.showModal();
        }}
        data-track-event="enterprise_clicked"
        data-track-prop-location={location}
        className={className ?? buttonClass("secondary")}
      >
        {children}
      </button>
      <dialog
        ref={ref}
        aria-labelledby={`talk-${location}`}
        // A click on the backdrop lands on the dialog itself, not its content.
        onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
        className="talk-dialog m-auto w-[calc(100%-32px)] max-w-[600px] shot-rim text-left text-ink-12 backdrop:bg-black/60 backdrop:backdrop-blur-[2px]"
      >
        <div className="overflow-hidden rounded-[11px] bg-frame">
          <div className="flex items-start justify-between gap-4 border-b-[0.5px] border-rule px-5 pt-6 pb-5 md:px-7">
            <div className="min-w-0">
              <p className="text-[12px] text-ink-10">Talk to the people who build Openinary</p>
              {/* All three headings share one grid cell, so the header is as
                  tall as the longest at any width and a topic change only
                  crossfades: nothing below moves. */}
              <div className="mt-1.5 grid">
                {(Object.keys(topics) as Topic[]).map((k) => (
                  <div
                    key={k}
                    aria-hidden={k !== topic || undefined}
                    className={cn(
                      "col-start-1 row-start-1 transition-[opacity,translate,filter] duration-300 ease-(--ease-out) motion-reduce:transition-none",
                      k === topic ? "opacity-100" : "pointer-events-none translate-y-1 opacity-0 blur-[2px]",
                    )}
                  >
                    <h2
                      id={k === topic ? `talk-${location}` : undefined}
                      className="text-[20px] leading-7 font-medium tracking-[-0.02em]"
                    >
                      {topics[k].title}
                    </h2>
                    <p className="mt-1 max-w-[440px] text-[13px] leading-5 text-ink-11">{topics[k].sub}</p>
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={() => ref.current?.close()}
              className={cn("grid size-7 shrink-0 place-items-center rounded-md text-ink-10 hover:bg-ink-4 hover:text-ink-12", focusRing)}
            >
              <X className="size-4" />
            </button>
          </div>
          <EnterpriseForm topic={topic} onTopic={setTopic} />
        </div>
      </dialog>
    </>
  );
}
