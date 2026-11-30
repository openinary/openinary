"use client";

import { Check, Code, Copy, KeyRound } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "skullet/react";

import { DeleteConfirmDialog } from "../components/delete-confirm-dialog";
import { cn } from "../lib/utils";
import { Button } from "../ui/button";
import { CopyInput } from "../ui/copy-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";

// The API settings page, in tiles: how to reach the API, then the keys that
// may. Shared by self-hosted and Cloud, which bring their own data and the
// fields of a new key.

export type ApiKeyItem = {
  id: string;
  name: string | null;
  start: string | null;
  enabled: boolean;
  createdAt: string | Date;
  expiresAt: string | Date | null;
  lastRequest: string | Date | null;
  /** Chips in the Access column: what the key reaches (its bucket). */
  scopes?: React.ReactNode[];
};

const SAMPLE_KEYS: ApiKeyItem[] = [0, 1].map((i) => ({
  id: `sample-${i}`,
  name: "Production server",
  start: "oin_ab",
  enabled: true,
  createdAt: new Date(0),
  expiresAt: null,
  lastRequest: new Date(0),
  scopes: ["Main"],
}));

const DAY = 86_400_000;
const rtf = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });
const UNITS = [
  ["year", 365 * DAY],
  ["month", 30 * DAY],
  ["day", DAY],
  ["hour", 3_600_000],
  ["minute", 60_000],
] as const;
function ago(date: Date) {
  const diff = date.getTime() - Date.now();
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return "just now";
}

const labelClass = "font-medium text-[13px]/5 text-ds-muted";
const fieldClass =
  "h-9 min-w-0 grow rounded-[8px] border border-ds-border bg-ds-field px-3 font-mono text-[12px]/5 outline-none focus-visible:border-ds-ring focus-visible:ring-[3px] focus-visible:ring-ds-ring/20";

/** Copies `text`; `copied` names what was copied for a moment after. */
function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string, which: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied((current) => (current === which ? null : current)), 1500);
  };
  return { copied, copy };
}

/**
 * A tile of the API page: its head (icon, title, what it is, actions on the
 * right), a rule, then the body, padded unless it holds a table.
 */
export function ApiTile({
  icon,
  title,
  description,
  actions,
  padded = true,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: React.ReactNode;
  actions?: React.ReactNode;
  padded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="ds-tile flex min-w-0 flex-col">
      <div className="flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-2 px-4 py-2.5">
        <span className="ds-icon-chip" aria-hidden>
          {icon}
        </span>
        <div className="flex min-w-0 grow basis-48 flex-col">
          <h2 className="font-medium text-[14px]/5">{title}</h2>
          <p className="text-[13px]/5 text-ds-muted text-pretty">{description}</p>
        </div>
        {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      <div className="ds-tile-divider" />
      <div className={cn("flex grow flex-col", padded && "p-4")}>{children}</div>
    </section>
  );
}

/**
 * How to reach the API: its base URL, a first request to paste (with the
 * key just made in it, when there is one), and where the rest is documented.
 */
export function ApiAccessCard({
  baseUrl,
  description,
  example,
  note,
  links,
}: {
  /** Null while it is not known yet (it can depend on the page's origin). */
  baseUrl: string | null;
  description: React.ReactNode;
  example: string;
  /** A sentence before the links: the rate limit, say. */
  note?: React.ReactNode;
  links: { label: string; href: string }[];
}) {
  const { copied, copy } = useCopy();
  const url = baseUrl ?? "https://media.example.com";
  return (
    <ApiTile icon={<Code />} title="REST API" description={description}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className={labelClass}>Base URL</span>
          <Skeleton loading={baseUrl === null}>
            <div className="flex gap-2">
              <input
                className={fieldClass}
                value={url}
                readOnly
                aria-label="Base URL"
                onFocus={(e) => e.target.select()}
              />
              <Button variant="outline" onClick={() => copy(url, "url")}>
                {copied === "url" ? <Check /> : <Copy />}
                {copied === "url" ? "Copied" : "Copy"}
              </Button>
            </div>
          </Skeleton>
        </div>

        <div className="relative">
          <pre className="overflow-x-auto rounded-[10px] border border-ds-border bg-ds-field px-3.5 py-3 pr-12 font-mono text-[12px]/5">
            {example}
          </pre>
          <button
            type="button"
            aria-label="Copy"
            onClick={() => copy(example, "example")}
            className="absolute top-2 right-2 flex size-7 cursor-pointer items-center justify-center rounded-[8px] text-ds-muted hover:bg-ds-hover hover:text-ds-text"
          >
            {copied === "example" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          </button>
        </div>

        <p className="text-[13px]/5 text-ds-muted">
          {note && <>{note} </>}
          {links.map((link, i) => (
            <span key={link.href}>
              {i > 0 && " · "}
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="text-ds-text underline underline-offset-2"
              >
                {link.label}
              </a>
            </span>
          ))}
        </p>
      </div>
    </ApiTile>
  );
}

/** A chip for the Access column. */
export function ApiKeyScope({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full truncate rounded-full bg-ds-hover px-1.5 py-px text-[11px]/4 text-ds-secondary",
        className,
      )}
      {...props}
    />
  );
}

const th = "px-3 py-2 text-left font-normal text-[12.5px]";

/**
 * Every key, as a table: what it reaches, how to recognise it, when it was
 * last used, and the way to revoke it (after a confirmation).
 */
export function ApiKeysCard({
  keys,
  isLoading,
  error,
  description,
  onCreate,
  onRevoke,
}: {
  keys: ApiKeyItem[] | undefined;
  isLoading?: boolean;
  error?: string | null;
  /** Who the keys act as, and what they reach, in a sentence. */
  description: React.ReactNode;
  /** Omitted for someone who may not make keys. */
  onCreate?: () => void;
  onRevoke: (key: ApiKeyItem) => Promise<unknown>;
}) {
  const [revoking, setRevoking] = useState<ApiKeyItem | null>(null);
  const shown = isLoading ? SAMPLE_KEYS : keys;

  return (
    <ApiTile
      icon={<KeyRound />}
      title="API keys"
      description={description}
      padded={false}
      actions={
        onCreate && (
          <Button size="sm" variant="outline" onClick={onCreate}>
            <KeyRound />
            New API key
          </Button>
        )
      }
    >
      {/* One skeleton across loading and loaded: under this id skullet
          recalls the table as it last looked, so the tile keeps its height. */}
      <Skeleton id="api-keys" loading={!!isLoading} label="Loading API keys">
        {error ? (
          <p className="px-5 py-6 text-center text-[13px]/5 text-ds-red">{error}</p>
        ) : shown?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[13px]/5">
              <thead>
                <tr className="text-ds-muted">
                  <th className={cn(th, "pl-5")}>Name</th>
                  <th className={th}>Access</th>
                  <th className={th}>Key</th>
                  <th className={th}>Last used</th>
                  <th className={cn(th, "pr-5")}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((key) => {
                  const expired =
                    !!key.expiresAt && new Date(key.expiresAt).getTime() < Date.now();
                  const lastRequest = key.lastRequest ? new Date(key.lastRequest) : null;
                  return (
                    <tr key={key.id} className="border-ds-divider border-t">
                      <td className="px-3 py-2.5 pl-5 font-medium">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate">{key.name ?? "Unnamed key"}</span>
                          {(expired || !key.enabled) && (
                            <ApiKeyScope className="bg-ds-red/10 text-ds-red">
                              {expired ? "Expired" : "Disabled"}
                            </ApiKeyScope>
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-wrap gap-1">{key.scopes}</span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-ds-muted">
                        {key.start ?? ""}…
                      </td>
                      <td className="px-3 py-2.5 text-ds-muted">
                        {lastRequest ? ago(lastRequest) : "Never"}
                      </td>
                      <td className="px-3 py-2.5 pr-5 text-right">
                        <Button size="sm" variant="outline" onClick={() => setRevoking(key)}>
                          Revoke
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-5 py-6 text-center text-[13px]/5 text-ds-muted">No API keys yet.</p>
        )}
      </Skeleton>

      <DeleteConfirmDialog
        isOpen={revoking !== null}
        onClose={() => setRevoking(null)}
        title={`Revoke ${revoking?.name ?? "this key"}?`}
        description="It stops working at once. Anything using it needs a new key."
        confirmLabel="Revoke"
        onConfirm={async () => {
          if (revoking) await onRevoke(revoking);
          setRevoking(null);
        }}
      />
    </ApiTile>
  );
}

/**
 * "New API key", then, once it exists, the key itself: the only time it can
 * be read. The host app brings the fields (name, bucket, expiry).
 */
export function CreateApiKeyDialog({
  open,
  onOpenChange,
  description,
  createdKey,
  pending,
  canSubmit = true,
  onSubmit,
  onEscapeKeyDown,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  description: React.ReactNode;
  createdKey: string | null;
  pending?: boolean;
  canSubmit?: boolean;
  onSubmit: () => void;
  /** To keep Escape for a select open inside: `event.preventDefault()`. */
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  children: React.ReactNode;
}) {
  // The shell of the bucket dialog: header, padded body, ruled footer.
  const header = "px-6 pt-6 pb-5";
  const footer = "flex items-center gap-2 border-ds-divider border-t px-6 py-4";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] max-w-[480px] gap-0 overflow-y-auto p-0"
        onEscapeKeyDown={onEscapeKeyDown}
      >
        {createdKey ? (
          <>
            <DialogHeader className={header}>
              <DialogTitle className="text-[18px]/7">Save your key</DialogTitle>
              <DialogDescription className="text-[14px]/6">
                Copy it now and keep it somewhere safe. It won't be shown again.
              </DialogDescription>
            </DialogHeader>
            <div className="px-6 pb-6">
              <CopyInput value={createdKey} />
            </div>
            <div className={footer}>
              <Button onClick={() => onOpenChange(false)} className="min-w-[96px]">
                Done
              </Button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (canSubmit && !pending) onSubmit();
            }}
          >
            <DialogHeader className={header}>
              <DialogTitle className="text-[18px]/7">Create a key</DialogTitle>
              <DialogDescription className="text-[14px]/6">{description}</DialogDescription>
            </DialogHeader>
            <div className="space-y-5 px-6 pb-6">{children}</div>
            <div className={footer}>
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || !canSubmit} className="min-w-[96px]">
                {pending ? "Creating..." : "Create key"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A labelled field of the new key form. */
export function ApiKeyField({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className={cn("block", labelClass)}>
        {label}
      </label>
      {children}
      {hint && <p className="text-[13px]/5 text-ds-muted">{hint}</p>}
    </div>
  );
}
