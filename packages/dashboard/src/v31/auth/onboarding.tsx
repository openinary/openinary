"use client";

/**
 * First-run questionnaire (prototype O01-O08), shared by Cloud and
 * self-hosted: one card over the wind, a few short steps, a segmented
 * progress bar. The first step asks whether this is for one person or a
 * team; the last ones set the team up (Cloud: plan and invitations;
 * self-hosted: how people get in). Someone joining a workspace another person
 * runs only answers the questions about themselves.
 *
 * Continue stays clickable when an answer is missing, so the click can point
 * at it. Saving and tracking the answers is the caller's (onComplete).
 */
import { DOCS_SITE_URL } from "@openinary/site";
import { rememberOnboarded, toSquareDataUrl } from "@openinary/ui";
import { Fragment, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Menu, MenuItem } from "../overlays";
import { Avatar, cx, defaultWorkspaceName, I, Spin } from "../primitives";
import { celebrate } from "./celebrate";
import { AuBtn, AuInput, AuWs, Mark, Wind } from "./frame";
import { onboardingSteps, type OnboardingStepId, type OnboardingVariant } from "./steps";

export { rememberOnboarded };

export type OnboardingInviteRole = "member" | "admin";
export interface OnboardingInvite {
  email: string;
  role: OnboardingInviteRole;
}

export interface OnboardingAnswers {
  /** "My team" on the first step. Always false for someone joining. */
  team: boolean;
  /** Who they are (solo) or how big the team is: a slug, "invited" when joining. */
  role: string;
  /** 128px square data URL, or null for none. */
  image: string | null;
  name: string;
  /** The team's name, when `team` (the same field as workspaceName on screen). */
  teamName: string;
  /** Solo: Cloud's bucket, or the self-hosted workspace. */
  workspaceName: string;
  /** Self-hosted only: 128px square data URL, or null for the default mark. */
  workspaceLogo: string | null;
  useCases: string[];
  /** Null when the step was skipped. */
  source: string | null;
  /** Cloud, team: filled rows only once onComplete gets them. */
  invites: OnboardingInvite[];
  /** Self-hosted, team: open Settings › Members once done. */
  thenAddPeople: boolean;
}

/** One plan on Cloud's plan step, built by the caller from @openinary/plans. */
export interface OnboardingPlan {
  id: string;
  name: string;
  /** Price and what happens at a limit, in one line. */
  note: string;
  /** The comparison's rows, in the same order and with the same labels on every plan. */
  specs: { label: string; value: string; unit?: string }[];
  /** Picking it goes through onUpgrade (a checkout) rather than straight on. */
  paid: boolean;
  current: boolean;
  cta: string;
}

export interface OnboardingProps {
  variant: OnboardingVariant;
  user: { name?: string | null; image?: string | null };
  /** The solo workspace (Cloud: the active bucket). No name derives one from the user's. */
  workspace: { name?: string; logo?: string | null };
  /** Set when this person joins a workspace someone else runs. */
  joining?: { name: string; logo?: string | null; detail: string };
  /** Cloud: the plan step's cards. Without them there is no plan step. */
  plans?: OnboardingPlan[];
  /** Cloud: the plan to put forward on the plan step (picked on the site). */
  preferredPlan?: string;
  /** Cloud: people the current plan allows, owner included. */
  seatLimit?: number;
  /** Cloud: asks for more seats than the plan has (opens the support chat). */
  onMoreSeats?: () => void;
  /** Self-hosted: the single sign-on providers this instance has set up. */
  providers?: { id: string; name: string }[];
  /** Picks up where a checkout left off. */
  resume?: { answers: OnboardingAnswers; step: OnboardingStepId };
  /** Shown under the source step, e.g. where the answers go. */
  note?: React.ReactNode;
  /** A paid plan was picked. `next` is the step to come back to, or null when the answers are final. */
  onUpgrade?: (answers: OnboardingAnswers, next: OnboardingStepId | null) => Promise<void>;
  /** Persists the answers. A throw keeps the user on the last step with a toast. */
  onComplete: (answers: OnboardingAnswers) => Promise<void>;
  /** Fires each time a step is left forwards, for analytics. */
  onStepComplete?: (step: OnboardingStepId, index: number, answers: OnboardingAnswers, skipped: boolean) => void;
}


// Values are what gets stored and tracked: stable slugs, whatever the label says.
const SOLO_ROLES = [
  ["student", "Student"],
  ["solo", "Solo developer"],
  ["freelancer", "Freelancer"],
  ["exploring", "Just exploring"],
] as const;
const TEAM_SIZES = [
  ["startup", "2 to 10"],
  ["growing", "11 to 50"],
  ["enterprise", "51 or more"],
  ["agency", "Agency for clients"],
] as const;
const USE_CASES = [
  ["images", "Optimizing images"],
  ["video", "Video delivery"],
  ["uploads", "User uploads"],
  ["ecommerce", "E-commerce catalog"],
  ["cms", "CMS or blog media"],
  ["saas", "SaaS product"],
  ["mobile", "Mobile app"],
  ["ai", "AI-generated media"],
  ["cloudinary", "Migrating from Cloudinary"],
  ["side-project", "Side project"],
  ["exploring", "Just exploring"],
] as const;
const SOURCES = [
  ["friend", "Friend or colleague"],
  ["x", "X (Twitter)"],
  ["linkedin", "LinkedIn"],
  ["youtube", "YouTube"],
  ["github", "GitHub"],
  ["reddit", "Reddit"],
  ["hacker-news", "Hacker News"],
  ["ai", "AI assistant"],
  ["search", "Search engine"],
  ["newsletter", "Blog or newsletter"],
  ["other", "Other"],
] as const;
const JOINING_ROLE = "invited";
const AUTH_DOCS_URL = `${DOCS_SITE_URL}/configuration/authentication`;

const COPY = {
  cloud: {
    solo: "Your media, your keys",
    team: "Shared buckets, files and keys",
  },
  "self-hosted": {
    solo: "One account, your media",
    team: "Accounts, roles and single sign-on",
  },
} satisfies Record<OnboardingVariant, unknown>;

// Deliberately loose: the server checks the address, this only catches typos.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BLANK_INVITE: OnboardingInvite = { email: "", role: "member" };

const ENTER = (
  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20 4v7a4 4 0 0 1-4 4H4" />
    <path d="m9 10-5 5 5 5" />
  </svg>
);

/** The wind on its own: drawn while a gate doesn't know yet whether the account has onboarded. */
export function OnboardingBackdrop() {
  return (
    <div className="ob ob-fixed">
      <Wind />
    </div>
  );
}

/** Replays the shake on the first flagged control, then focuses it. */
function shake(el: HTMLElement | null | undefined) {
  if (!el) return;
  el.classList.remove("ob-shake");
  void el.offsetWidth;
  el.classList.add("ob-shake");
  el.addEventListener("animationend", () => el.classList.remove("ob-shake"), { once: true });
  (el.matches("input, button") ? el : el.querySelector<HTMLElement>("input, button"))?.focus();
}

function Chips({
  label,
  options,
  isOn,
  onPick,
  multiple,
  invalid,
}: {
  label: string;
  options: readonly (readonly [string, string])[];
  isOn: (v: string) => boolean;
  onPick: (v: string) => void;
  multiple?: boolean;
  invalid?: boolean;
}) {
  return (
    <div
      className="ob-chips"
      role={multiple ? "group" : "radiogroup"}
      aria-label={label}
      aria-invalid={invalid || undefined}
      data-missing={invalid || undefined}
    >
      {options.map(([v, l]) => {
        const on = isOn(v);
        return (
          <button
            key={v}
            type="button"
            role={multiple ? undefined : "radio"}
            aria-checked={multiple ? undefined : on}
            aria-pressed={multiple ? on : undefined}
            className={cx("ob-chip", on && "on")}
            onClick={() => onPick(v)}
          >
            {multiple && on && <I n="check" s="xs" />}
            {l}
          </button>
        );
      })}
    </div>
  );
}

/** The picture, an upload badge on its corner, a veil on hover; opens a file picker. */
function Pick({
  label,
  value,
  fallback,
  round,
  onChange,
}: {
  label: string;
  value: string | null;
  fallback: React.ReactNode;
  round?: boolean;
  onChange: (v: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="ob-up" aria-label={label} onClick={() => input.current?.click()}>
        <span className={cx("ob-pick", round && "round")}>
          {value ? <img src={value} alt="" className="ob-img" /> : fallback}
          <span className="ob-veil">
            <I n="upload" s="s" />
          </span>
        </span>
        <span className="ob-upb">
          <I n="upload" s="xs" />
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="ob-file"
        tabIndex={-1}
        aria-hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            onChange(await toSquareDataUrl(file));
          } catch {
            toast.error("That image could not be read. Try a PNG or JPEG.");
          }
        }}
      />
    </>
  );
}

const Field = ({ label, err, children }: { label?: string; err?: string | false; children: React.ReactNode }) => (
  <div className="ob-f">
    {label && <span className="au-lbl">{label}</span>}
    {children}
    {err && (
      <span className="au-err" role="alert">
        {err}
      </span>
    )}
  </div>
);

export function Onboarding({
  variant,
  user,
  workspace,
  joining,
  plans,
  preferredPlan,
  seatLimit,
  onMoreSeats,
  providers,
  resume,
  note,
  onUpgrade,
  onComplete,
  onStepComplete,
}: OnboardingProps) {
  const copy = COPY[variant];
  const card = useRef<HTMLFormElement>(null);
  const [answers, setAnswers] = useState<OnboardingAnswers>(
    () =>
      resume?.answers ?? {
        team: false,
        role: joining ? JOINING_ROLE : "",
        image: user.image ?? null,
        name: user.name ?? "",
        teamName: user.name?.trim() ? defaultWorkspaceName(user.name) : "",
        workspaceName: workspace.name ?? (user.name?.trim() ? defaultWorkspaceName(user.name) : ""),
        workspaceLogo: workspace.logo ?? null,
        useCases: [],
        source: null,
        invites: [],
        thenAddPeople: false,
      },
  );
  const steps = onboardingSteps(variant, {
    team: answers.team,
    joining: !!joining,
    plans: !!plans?.length,
    canInvite: seatLimit === undefined || seatLimit > 1,
  });
  // Back from a checkout: the step it left for, or the plan step again.
  const [index, setIndex] = useState(() => {
    if (!resume) return 0;
    const at = steps.indexOf(resume.step);
    return at >= 0 ? at : Math.max(0, steps.indexOf("plan"));
  });
  const step = steps[index] ?? steps[0];
  const last = index === steps.length - 1;
  const freeSeats = seatLimit === undefined ? Number.POSITIVE_INFINITY : seatLimit - 1;
  const [rows, setRows] = useState<OnboardingInvite[]>(() =>
    resume?.answers.invites.length
      ? resume.answers.invites.slice(0, Math.max(1, freeSeats))
      : Array.from({ length: Math.max(1, Math.min(2, freeSeats)) }, () => ({ ...BLANK_INVITE })),
  );
  const firstRows = useRef(rows.length);
  const [dir, setDir] = useState(1);
  const [tried, setTried] = useState<OnboardingStepId | null>(null);
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const [pickedPlan, setPickedPlan] = useState<string>();
  const set = (patch: Partial<OnboardingAnswers>) => setAnswers((a) => ({ ...a, ...patch }));

  // One field on screen for the team's name and the solo workspace's.
  const wsKey = answers.team ? "teamName" : "workspaceName";
  const wsValue = answers[wsKey];
  const filled = rows.filter((r) => r.email.trim());
  const missing = {
    role: step === "who" && !answers.role,
    name: step === "profile" && !answers.name.trim(),
    workspace: step === "profile" && !joining && !wsValue.trim(),
    useCases: step === "use_cases" && answers.useCases.length === 0,
    source: step === "source" && !answers.source,
    invites: step === "invite" && (filled.some((r) => !EMAIL.test(r.email.trim())) || filled.length > freeSeats),
  };
  const canContinue = !Object.values(missing).some(Boolean);
  const flagged = (f: keyof typeof missing) => tried === step && missing[f];

  const go = (next: number) => {
    setDir(next > index ? 1 : -1);
    setIndex(next);
  };

  const finalAnswers = (a: OnboardingAnswers, invites = filled): OnboardingAnswers => ({
    ...a,
    name: a.name.trim(),
    teamName: a.teamName.trim(),
    workspaceName: a.workspaceName.trim(),
    invites: a.team ? invites.map((r) => ({ ...r, email: r.email.trim() })) : [],
  });

  const finish = async (a: OnboardingAnswers, invites = filled) => {
    setSaving(true);
    try {
      await onComplete(finalAnswers(a, invites));
      rememberOnboarded();
      // The dashboard is opening behind the card: mark the moment once.
      setTimeout(() => {
        celebrate();
        toast.success("You're set up. Welcome to Openinary.");
      }, 450);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save your answers");
      setSaving(false);
    }
  };

  const advance = (a: OnboardingAnswers, skipped = false) => {
    onStepComplete?.(step, index, a, skipped);
    if (last) return void finish(a);
    go(index + 1);
  };

  const submit = () => {
    if (saving || upgrading) return;
    if (step === "plan") return void (chosenPlan && pickPlan(chosenPlan));
    if (canContinue) return void advance(answers);
    setTried(step);
    requestAnimationFrame(() => shake(card.current?.querySelector<HTMLElement>("[data-missing]")));
  };

  // Enter continues wherever focus is, as the key on Continue promises.
  // Links and the other buttons (Back, Skip, Add another...) keep their own Enter.
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.isComposing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (t?.closest("a, select, textarea, [role=menu], [role=dialog]")) return;
      if (t instanceof HTMLButtonElement && t.type === "button" && !t.closest('[role="radiogroup"], [role="group"]')) return;
      e.preventDefault();
      submitRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const skip = () => {
    const patch: Partial<OnboardingAnswers> =
      step === "use_cases" ? { useCases: [] } : step === "source" ? { source: null } : {};
    const a = { ...answers, ...patch };
    set(patch);
    if (step === "invite") {
      onStepComplete?.(step, index, a, true);
      return void finish(a, []);
    }
    advance(a, true);
  };

  const pickPlan = async (plan: OnboardingPlan) => {
    if (!plan.paid || plan.current || !onUpgrade) return advance(answers);
    onStepComplete?.(step, index, answers, false);
    setUpgrading(true);
    try {
      // On Free a team has no invite step yet; paying adds the seats for it.
      const next = steps[index + 1] ?? (answers.team && variant === "cloud" ? "invite" : null);
      await onUpgrade(finalAnswers(answers), next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open the checkout");
      setUpgrading(false);
    }
  };

  const setRow = (i: number, patch: Partial<OnboardingInvite>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const teamLabel = answers.teamName.trim() || "your team";
  const title = {
    who: "Who is Openinary for?",
    profile: joining ? `Welcome to ${joining.name}` : "Set up your profile",
    use_cases: joining
      ? "What will you use Openinary for?"
      : answers.team
        ? `What is ${teamLabel} building?`
        : "What are you building?",
    source: "Where did you hear about us?",
    plan: answers.team ? `Pick a plan for ${teamLabel}` : "Pick a plan",
    invite: `Invite your team to ${teamLabel}`,
    team_access: `Bring ${answers.team ? teamLabel : "your team"} onto this instance`,
  }[step];

  const nextLabel =
    step === "invite" && filled.length > 0
      ? `Send ${filled.length} ${filled.length === 1 ? "invite" : "invites"}`
      : last
        ? "Open the dashboard"
        : "Continue";
  const skipLabel = step === "use_cases" || step === "source" ? "Skip" : step === "invite" ? "Skip for now" : null;
  const busy = saving || upgrading;
  const paidPlan = plans?.find((p) => p.paid);
  const hiPlan =
    plans?.find((p) => p.current && p.paid)?.id ??
    plans?.find((p) => p.id === preferredPlan)?.id ??
    (answers.team ? paidPlan?.id : plans?.find((p) => !p.paid)?.id);
  const chosenPlan = plans?.find((p) => p.id === (pickedPlan ?? hiPlan));
  const width = step === "plan" || step === "invite" || step === "team_access" ? 520 : 460;
  const seatsUsed = 1 + filled.length;
  const over = filled.length > freeSeats;

  return (
    <div className="ob ob-fixed">
      <Wind />
      <div className="ob-wrap" style={{ maxWidth: width }}>
        <div className="ob-brand">
          <Mark />
          Openinary
        </div>
        <form
          ref={card}
          noValidate
          className="ob-card"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="ob-prog">
            <div
              className="ob-bars"
              role="progressbar"
              aria-label="Setup progress"
              aria-valuemin={1}
              aria-valuemax={steps.length}
              aria-valuenow={index + 1}
            >
              {steps.map((id, i) => (
                <i key={id} className={i <= index ? "on" : undefined} />
              ))}
            </div>
            <span>
              Step {index + 1} of {steps.length}
            </span>
          </div>

          <div key={step} className={cx("ob-step", dir < 0 && "back")}>
            <h1 className="ob-h">{title}</h1>
            <div className="ob-body">
              {step === "who" && (
                <>
                  <div className="ob-whos" role="radiogroup" aria-label="Who is Openinary for?">
                    {(
                      [
                        [false, "user", "Just me", copy.solo],
                        [true, "users", "My team", copy.team],
                      ] as const
                    ).map(([team, icon, t, d]) => (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={answers.team === team}
                        className={cx("ob-who", answers.team === team && "on")}
                        onClick={() => answers.team !== team && set({ team, role: "" })}
                      >
                        <span className="ob-whoi">
                          <I n={icon} />
                        </span>
                        <span className="ob-whot">
                          <b>{t}</b>
                          <span>{d}</span>
                        </span>
                        <span className="ob-radio" />
                      </button>
                    ))}
                  </div>
                  <Field
                    label={answers.team ? "How many people?" : "What best describes you?"}
                    err={flagged("role") && "Choose one."}
                  >
                    <Chips
                      label={answers.team ? "How many people?" : "What best describes you?"}
                      options={answers.team ? TEAM_SIZES : SOLO_ROLES}
                      isOn={(v) => answers.role === v}
                      onPick={(role) => set({ role })}
                      invalid={flagged("role")}
                    />
                  </Field>
                </>
              )}

              {step === "profile" && (
                <>
                  {joining && (
                    <div className="au-card ob-join">
                      <AuWs name={joining.name} logo={joining.logo} size={28} />
                      <div className="ob-joint">
                        <b className="trunc">{joining.name}</b>
                        <div className="f">{joining.detail}</div>
                      </div>
                    </div>
                  )}
                  <div className="ob-pair">
                    <Pick
                      label="Change profile picture"
                      round
                      value={answers.image}
                      fallback={<Avatar name={answers.name || "?"} size={38} />}
                      onChange={(image) => set({ image })}
                    />
                    <div className="ob-f">
                      <AuInput
                        label="Your name"
                        autoFocus
                        autoComplete="name"
                        maxLength={60}
                        placeholder="Your name"
                        value={answers.name}
                        err={flagged("name") && "Tell us your name."}
                        data-missing={flagged("name") || undefined}
                        onChange={(e) => {
                          const name = e.target.value;
                          // The workspace name follows "Ada's Workspace" until it is typed over.
                          const next = name.trim() ? defaultWorkspaceName(name) : "";
                          setAnswers((a) => {
                            const follows = (v: string) => !v.trim() || v === defaultWorkspaceName(a.name);
                            return {
                              ...a,
                              name,
                              ...(follows(a.workspaceName) && { workspaceName: next }),
                              ...(follows(a.teamName) && { teamName: next }),
                            };
                          });
                        }}
                      />
                    </div>
                  </div>
                  {!joining && (
                    <>
                      <div className="ob-pair">
                        {variant === "self-hosted" ? (
                          <Pick
                            label="Change workspace logo"
                            value={answers.workspaceLogo}
                            fallback={<AuWs name={wsValue || "?"} size={38} />}
                            onChange={(workspaceLogo) => set({ workspaceLogo })}
                          />
                        ) : (
                          <span className="ob-pick">
                            <AuWs name={wsValue || "?"} size={38} />
                          </span>
                        )}
                        <div className="ob-f">
                          <AuInput
                            label="Workspace name"
                            maxLength={60}
                            placeholder={answers.team ? "Acme" : "My Workspace"}
                            value={wsValue}
                            err={flagged("workspace") && "Give it a name."}
                            data-missing={flagged("workspace") || undefined}
                            onChange={(e) => set({ [wsKey]: e.target.value })}
                          />
                        </div>
                      </div>
                      <p className="ob-note">You can rename the workspace later in Settings › General.</p>
                    </>
                  )}
                </>
              )}

              {step === "use_cases" && (
                <Field err={flagged("useCases") && "Pick at least one, or skip this step."}>
                  <Chips
                    multiple
                    label="Use cases"
                    options={USE_CASES}
                    isOn={(v) => answers.useCases.includes(v)}
                    onPick={(v) =>
                      set({
                        useCases: answers.useCases.includes(v)
                          ? answers.useCases.filter((u) => u !== v)
                          : [...answers.useCases, v],
                      })
                    }
                    invalid={flagged("useCases")}
                  />
                </Field>
              )}

              {step === "source" && (
                <>
                  <Field err={flagged("source") && "Choose one, or skip."}>
                    <Chips
                      label="Where did you hear about us?"
                      options={SOURCES}
                      isOn={(v) => answers.source === v}
                      onPick={(source) => set({ source })}
                      invalid={flagged("source")}
                    />
                  </Field>
                  {note && <p className="ob-note">{note}</p>}
                </>
              )}

              {step === "plan" && plans && (
                <>
                  <div className="ob-whos" role="radiogroup" aria-label="Plan">
                    {plans.map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        role="radio"
                        aria-checked={plan === chosenPlan}
                        className={cx("ob-who", plan === chosenPlan && "on")}
                        disabled={busy}
                        onClick={() => setPickedPlan(plan.id)}
                      >
                        <span className="ob-whot">
                          <b>
                            {plan.name}
                            {plan.current && <span className="tag">Current</span>}
                          </b>
                          <span>{plan.note}</span>
                        </span>
                        <span className="ob-radio" />
                      </button>
                    ))}
                  </div>
                  <div className="ob-specs" style={{ gridTemplateColumns: `auto repeat(${plans.length}, 1fr)` }}>
                    <span />
                    {plans.map((plan) => (
                      <b key={plan.id} className={cx(plan !== chosenPlan && "off")}>
                        {plan.name}
                      </b>
                    ))}
                    {plans[0].specs.map((row, i) => (
                      <Fragment key={row.label}>
                        <span className="ob-specl">{row.label}</span>
                        {plans.map((plan) => {
                          const spec = plan.specs[i];
                          return (
                            <span key={plan.id} className={cx(plan !== chosenPlan && "off")}>
                              {spec.value}
                              {spec.unit && <em>{spec.unit}</em>}
                            </span>
                          );
                        })}
                      </Fragment>
                    ))}
                  </div>
                  {answers.team && seatLimit === 1 && (
                    <p className="ob-note ob-c">
                      On Free it's just you. Enable pay as you go to invite your team, now or later from Settings ›
                      Members.
                    </p>
                  )}
                </>
              )}

              {step === "invite" && (
                <>
                  <div className="ob-invs">
                    {rows.map((row, i) => {
                      const bad = tried === "invite" && !!row.email.trim() && !EMAIL.test(row.email.trim());
                      return (
                        // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id until sent
                        <div key={i} className="ob-inv">
                          <AuInput
                            type="email"
                            aria-label={`Email ${i + 1}`}
                            autoFocus={i === 0 || i >= firstRows.current}
                            placeholder="teammate@company.com"
                            value={row.email}
                            err={bad}
                            data-missing={bad || undefined}
                            onChange={(e) => setRow(i, { email: e.target.value })}
                          />
                          <Menu
                            align="start"
                            title="Role"
                            trigger={
                              <button type="button" className="au-in ob-role" aria-label={`Role ${i + 1}`}>
                                {row.role === "admin" ? "Admin" : "Member"}
                                <I n="updown" s="xs" />
                              </button>
                            }
                          >
                            {(["member", "admin"] as const).map((r) => (
                              <MenuItem key={r} checked={row.role === r} onSelect={() => setRow(i, { role: r })}>
                                {r === "admin" ? "Admin" : "Member"}
                              </MenuItem>
                            ))}
                          </Menu>
                          <button
                            type="button"
                            className="btn ghost ic"
                            aria-label={`Remove row ${i + 1}`}
                            disabled={rows.length === 1}
                            onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                          >
                            <I n="x" s="s" />
                          </button>
                        </div>
                      );
                    })}
                    {rows.length < freeSeats && (
                      <button
                        type="button"
                        className="btn ghost ob-add"
                        onClick={() => setRows((rs) => [...rs, { ...BLANK_INVITE }])}
                      >
                        <I n="plus" s="s" />
                        Add another
                      </button>
                    )}
                  </div>
                  {seatLimit !== undefined && (
                    <div className={cx("ob-seats", over && "over")} role={over ? "alert" : undefined}>
                      <span>
                        {over
                          ? seatLimit === 1
                            ? "Your plan has one seat, yours. Enable pay as you go to invite people."
                            : `Your plan has ${seatLimit} seats, you included. Remove ${filled.length - freeSeats} to continue.`
                          : `${seatsUsed} of ${seatLimit} seats, you included`}
                      </span>
                      <span className="ob-pips" aria-hidden>
                        {Array.from({ length: Math.min(seatLimit, 20) }, (_, i) => (
                          // biome-ignore lint/suspicious/noArrayIndexKey: fixed length
                          <i key={i} className={i < seatsUsed ? "on" : undefined} />
                        ))}
                      </span>
                    </div>
                  )}
                  {onMoreSeats && seatLimit !== undefined && rows.length >= freeSeats && (
                    <p className="ob-note">
                      Need more seats?{" "}
                      <button type="button" className="au-a" onClick={onMoreSeats}>
                        Contact us
                      </button>
                    </p>
                  )}
                </>
              )}

              {step === "team_access" && (
                <div className="ob-accs">
                  <div className="ob-acc">
                    <span className="ob-whoi">
                      <I n="key" />
                    </span>
                    <div className="ob-whot">
                      <b>
                        Single sign-on
                        <span className={cx("badge", "ob-badge", !!providers?.length && "on")}>
                          {providers?.length ? providers.map((p) => p.name).join(", ") : "Not set up"}
                        </span>
                      </b>
                      <span>Google Workspace, Entra, Okta or any OIDC provider</span>
                    </div>
                    <a className="btn" href={AUTH_DOCS_URL} target="_blank" rel="noreferrer">
                      Guide
                      <I n="ext" />
                    </a>
                  </div>
                  <div className="ob-acc">
                    <span className="ob-whoi">
                      <I n="users" />
                    </span>
                    <div className="ob-whot">
                      <b>Add people</b>
                      <span>Create accounts and pick each one's role</span>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() => {
                        const a = { ...answers, thenAddPeople: true };
                        set({ thenAddPeople: true });
                        onStepComplete?.(step, index, a, false);
                        void finish(a);
                      }}
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="ob-actions">
            {index > 0 ? (
              <button type="button" className="btn ghost" disabled={busy} onClick={() => go(index - 1)}>
                <I n="back" />
                Back
              </button>
            ) : (
              <span />
            )}
            <div className="ob-acts">
              {skipLabel && (
                <button type="button" className="btn ghost" disabled={busy} onClick={skip}>
                  {skipLabel}
                </button>
              )}
              {/* aria-disabled, not disabled: a click on an incomplete step points at what is missing. */}
              <button type="submit" className="btn pri ob-next" aria-disabled={!canContinue || busy || undefined}>
                {(saving || upgrading) && <Spin />}
                {step === "plan" ? chosenPlan?.cta : nextLabel}
                <kbd>{ENTER}</kbd>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
