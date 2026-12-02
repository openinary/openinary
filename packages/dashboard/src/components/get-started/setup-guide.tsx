"use client";

import { CircularProgress } from "@openinary/ui";
import { cn } from "@openinary/ui/server";
import { ArrowRight, Check, Code, EyeOff, Sparkles, X } from "lucide-react";
import { Popover } from "radix-ui";
import { useState, useSyncExternalStore } from "react";
import { Skeleton } from "skullet/react";

import { useDashboard } from "../../adapter";
import { useHydrated } from "../../hooks/use-hydrated";

import { type OnboardingStep, type SetupPath, useOnboarding } from "./use-onboarding";

const HIDDEN_KEY = "openinary:setup-guide-hidden";
const hiddenListeners = new Set<() => void>();

// ponytail: hiding is per browser and has no way back in the UI yet; add a
// "Show setup guide" entry somewhere if people ask for it back.
function useGuideHidden() {
  const hidden = useSyncExternalStore(
    (notify) => {
      hiddenListeners.add(notify);
      return () => hiddenListeners.delete(notify);
    },
    () => localStorage.getItem(HIDDEN_KEY) === "1",
    () => false,
  );
  const hide = () => {
    localStorage.setItem(HIDDEN_KEY, "1");
    for (const notify of hiddenListeners) notify();
  };
  return [hidden, hide] as const;
}

/**
 * The setup guide, at the foot of the sidebar until setup is done or the
 * person hides it: a row with progress as a ring, which opens a card. The card
 * offers two paths (with an agent, or in code), then the steps both share.
 * Only the next step shows what to do; the rest is one line each.
 */
export function SetupGuide() {
  const { isReady } = useOnboarding();
  // Client-only, so the skeleton can recall its last shape (useHydrated).
  if (!useHydrated()) return null;
  // Mounted from the first paint: skullet remembers whether the row showed
  // last time under this id, so the slot keeps its height (or none, once
  // setup is done) while progress loads, instead of the row popping in.
  return (
    <Skeleton id="setup-guide" loading={!isReady} label="Loading your progress">
      <SetupGuideRow />
    </Skeleton>
  );
}

function SetupGuideRow() {
  const { steps, pathLength, path, setPath, completed, total, isComplete } =
    useOnboarding();
  const [hidden, hide] = useGuideHidden();
  const [open, setOpen] = useState(false);
  if (isComplete || hidden) return null;
  const next = steps.find((step) => !step.done);
  const progress = (completed / total) * 100;
  const close = () => setOpen(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label="Setup guide"
        className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-2.5 text-[13px]/5 text-ds-secondary outline-none ring-1 ring-ds-border transition-colors hover:bg-ds-hover hover:text-ds-text focus-visible:outline-2 focus-visible:outline-ds-ring data-[state=open]:bg-ds-hover data-[state=open]:text-ds-text group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:ring-0"
      >
        <CircularProgress
          value={progress}
          size={14}
          thickness={2}
          className="mi-grow shrink-0 text-ds-green"
        />
        <span className="flex-1 truncate text-left group-data-[collapsible=icon]:hidden">
          Setup guide
        </span>
        <span className="text-ds-faint text-xs tabular-nums group-data-[collapsible=icon]:hidden">
          {completed}/{total}
        </span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="end"
          sideOffset={8}
          collisionPadding={8}
          className="ds-modal data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-left-2 z-50 w-[min(320px,calc(100vw-1rem))] origin-(--radix-popover-content-transform-origin) overflow-hidden rounded-[14px]! text-ds-text outline-none duration-200 data-[state=closed]:animate-out data-[state=open]:animate-in"
        >
          <div className="flex items-center gap-3 py-3.5 pr-3 pl-4">
            <CircularProgress
              value={progress}
              size={30}
              thickness={3}
              className="shrink-0 text-ds-green"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[14px]/5">Setup guide</p>
              <p className="text-[12.5px]/[18px] text-ds-muted tabular-nums">
                {completed} of {total} done
              </p>
            </div>
            <Popover.Close
              aria-label="Close the guide"
              className="flex size-7 cursor-pointer items-center justify-center rounded-[8px] text-ds-muted outline-none transition-[background-color,color,scale] hover:bg-ds-hover hover:text-ds-text focus-visible:outline-2 focus-visible:outline-ds-ring active:scale-95"
            >
              <X className="mi-close size-4" />
            </Popover.Close>
          </div>

          {setPath && <PathSwitch path={path} onChange={setPath} />}

          <StepList steps={steps.slice(0, pathLength)} next={next} onNavigate={close} />
          {total > pathLength && (
            <StepList
              title="Then, either way"
              steps={steps.slice(pathLength)}
              next={next}
              onNavigate={close}
            />
          )}

          <div className="border-ds-divider border-t">
            <button
              type="button"
              onClick={hide}
              className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-2.5 text-[13px]/5 text-ds-secondary outline-none transition-colors hover:bg-ds-row-hover hover:text-ds-text focus-visible:bg-ds-row-hover"
            >
              <EyeOff className="size-4 text-ds-faint" />
              Hide the guide
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const PATHS: { value: SetupPath; label: string; Icon: typeof Code }[] = [
  { value: "agent", label: "With an agent", Icon: Sparkles },
  { value: "code", label: "In your code", Icon: Code },
];

function PathSwitch({
  path,
  onChange,
}: {
  path: SetupPath;
  onChange: (path: SetupPath) => void;
}) {
  return (
    <div className="relative mx-3 mb-2.5 grid grid-cols-2 rounded-[9px] bg-ds-panel p-[3px] ring-1 ring-ds-border ring-inset">
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] rounded-[7px] bg-ds-active ring-1 ring-ds-border-strong ring-inset transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
          path === "code" && "translate-x-full",
        )}
      />
      {PATHS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={path === value}
          onClick={() => onChange(value)}
          className={cn(
            "relative flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-[7px] text-[12.5px] outline-none transition-colors focus-visible:outline-2 focus-visible:outline-ds-ring",
            path === value ? "font-medium text-ds-text" : "text-ds-faint hover:text-ds-text",
          )}
        >
          <Icon className="size-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}

function StepList({
  title,
  steps,
  next,
  onNavigate,
}: {
  title?: string;
  steps: OnboardingStep[];
  next: OnboardingStep | undefined;
  onNavigate: () => void;
}) {
  const { Link } = useDashboard();
  return (
    <div className="border-ds-divider border-t py-1.5">
      {title && (
        <p className="px-4 pt-1.5 pb-1 font-medium text-[12.5px]/[18px] text-ds-muted">
          {title}
        </p>
      )}
      <ol>
        {steps.map((step) => {
          const current = step === next;
          return (
            <li key={step.id}>
              <Link
                href={step.href}
                onClick={onNavigate}
                className="flex gap-2.5 px-4 py-[7px] transition-colors hover:bg-ds-row-hover"
              >
                <span
                  className={cn(
                    "mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full",
                    step.done && "bg-ds-green text-ds-inverse-text",
                    current && "inset-ring-[1.5px] inset-ring-ds-text",
                    !step.done && !current && "inset-ring-[1.5px] inset-ring-ds-border-hover",
                  )}
                >
                  {step.done && <Check className="mi-pop size-2.5" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "flex items-center gap-1 text-[13px]/5",
                      current && "font-medium text-ds-text",
                      step.done && "text-ds-faint",
                      !step.done && !current && "text-ds-secondary",
                    )}
                  >
                    {step.title}
                    {current && (
                      <ArrowRight className="mi-arrow ml-auto size-3.5 text-ds-faint" />
                    )}
                  </span>
                  {current && (
                    <span className="mt-0.5 block text-[12.5px]/[18px] text-ds-muted text-pretty">
                      {step.description}
                    </span>
                  )}
                </span>
              </Link>
              {current && step.prompt && <PromptToCopy prompt={step.prompt} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Outside the step's link, so copying doesn't navigate. */
function PromptToCopy({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(prompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="mr-4 mb-1.5 ml-[44px] flex items-start gap-2 rounded-[8px] bg-(--ds-code) py-2 pr-2 pl-2.5 ring-1 ring-ds-border ring-inset">
      <span className="flex-1 text-[12px]/[17px] text-ds-secondary">“{prompt}”</span>
      <button
        type="button"
        onClick={copy}
        aria-live="polite"
        className={cn(
          "h-[22px] w-[54px] shrink-0 cursor-pointer rounded-[6px] bg-ds-hover text-[11.5px] outline-none transition-[color,scale] focus-visible:outline-2 focus-visible:outline-ds-ring active:scale-95",
          copied ? "text-ds-green" : "text-ds-muted hover:text-ds-text",
        )}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
