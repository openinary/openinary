"use client";

import {
  cn,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  settingsFieldLabelClass,
  Spinner,
  Button,
  Input,
} from "@openinary/ui";
import { useState } from "react";

import { SolarBuckets } from "../../ui/solar-icons";
import { CloudIcon, PROVIDERS, providerById, type ProviderId } from "./providers";
import type { BucketConnection, BucketView } from "./use-buckets";

/** What the form holds; the region field holds R2's account id for R2. */
type Draft = {
  provider: ProviderId;
  region: string;
  /** Set once "Change endpoint" is used, or when an edited bucket's differs from the provider's. */
  customEndpoint: string | null;
  bucketName: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
  name: string;
};

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

const R2_HOST =/^https:\/\/([a-f0-9]{32})\.r2\.cloudflarestorage\.com$/;

function draftOf(bucket: BucketView | null): Draft {
  if (!bucket) {
    return {
      provider: "aws",
      region: "",
      customEndpoint: null,
      bucketName: "",
      prefix: "",
      accessKeyId: "",
      secretAccessKey: "",
      name: "",
    };
  }
  const provider = providerById(bucket.provider);
  // R2 stores "auto" as its region: the account id lives in the endpoint.
  const region =
    provider.id === "r2" ? (bucket.endpoint?.match(R2_HOST)?.[1] ?? "") : bucket.region;
  const derived = provider.endpointFor(region);
  return {
    provider: provider.id,
    region,
    customEndpoint:
      provider.id === "other" || (bucket.endpoint ?? null) !== derived ? (bucket.endpoint ?? "") : null,
    bucketName: bucket.bucketName,
    prefix: bucket.prefix ?? "",
    accessKeyId: "",
    secretAccessKey: "",
    name: bucket.name,
  };
}

/**
 * "Add a bucket", or edit one (`bucket` given). Saving sends the connection
 * to the API, which writes a small probe object before keeping anything, so
 * the dialog stays open on the provider's own error.
 *
 * Editing: a rename alone needs no keys. Anything about the connection needs
 * both keys again, since the secret never leaves the server.
 */
/** What saving sends: a connection, a rename, or (Cloud) a managed bucket. */
export type BucketChange = BucketConnection | { name: string } | { managed: true; name: string };

/**
 * Cloud only: buckets can also be managed by Openinary (the default), and the
 * customer's own bucket depends on the plan.
 */
export type ManagedOption = {
  externalAllowed: boolean;
  onUpgrade: () => void;
  /** Where managed buckets are stored, said once in the form ("Western Europe (WEUR)"). */
  region?: string;
};

export function BucketDialog({
  open,
  onOpenChange,
  bucket,
  onSave,
  managed,
  extra,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bucket: BucketView | null;
  onSave: (change: BucketChange) => Promise<unknown>;
  managed?: ManagedOption;
  /** More fields under the name, for what only the caller knows about (Cloud: the environment). */
  extra?: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[560px] gap-0 overflow-y-auto p-0">
        {/* Remounted per open, so each one starts from the bucket as saved. */}
        {open && (
          <BucketForm
            bucket={bucket}
            onSave={onSave}
            managed={bucket ? undefined : managed}
            extra={extra}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function BucketForm({
  bucket,
  onSave,
  managed,
  extra,
  onDone,
}: {
  bucket: BucketView | null;
  onSave: (change: BucketChange) => Promise<unknown>;
  managed?: ManagedOption;
  extra?: React.ReactNode;
  onDone: () => void;
}) {
  const initial = draftOf(bucket);
  const [kind, setKind] = useState<"managed" | "external">(managed ? "managed" : "external");
  const isManaged = kind === "managed";
  const locked = kind === "external" && managed !== undefined && !managed.externalAllowed;
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setError(null);
  };

  const provider = providerById(draft.provider);
  const region = provider.fixedRegion ?? draft.region.trim();
  const derived = region ? provider.endpointFor(region) : null;
  const endpoint = draft.customEndpoint ?? derived;
  const showEndpointField = draft.customEndpoint !== null || provider.id === "other";

  const connectionChanged =
    !bucket ||
    (["provider", "region", "customEndpoint", "bucketName", "prefix"] as const).some(
      (key) => draft[key] !== initial[key],
    ) ||
    draft.accessKeyId !== "" ||
    draft.secretAccessKey !== "";
  const keysGiven = draft.accessKeyId.trim() !== "" && draft.secretAccessKey !== "";
  const name = draft.name.trim() || (isManaged ? "" : provider.label);
  const ready = isManaged
    ? !saving && name !== ""
    : !locked &&
    !saving &&
    draft.bucketName.trim() !== "" &&
    (provider.id === "aws" || provider.id === "other" || region !== "" || !!draft.customEndpoint) &&
    (provider.id !== "other" || !!draft.customEndpoint?.trim()) &&
    (!connectionChanged || keysGiven) &&
    (connectionChanged || name !== initial.name);

  const submit = async () => {
    setSaving(true);
    try {
      await onSave(
        isManaged
          ? { managed: true, name }
          : connectionChanged
          ? {
              name,
              provider: provider.id,
              region: provider.regionSent?.(region) ?? (region || "auto"),
              endpoint: endpoint?.trim() || null,
              bucketName: draft.bucketName.trim(),
              prefix: draft.prefix.trim(),
              accessKeyId: draft.accessKeyId.trim(),
              secretAccessKey: draft.secretAccessKey,
            }
          : { name },
      );
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save this bucket");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void submit();
      }}
    >
      <DialogHeader className="px-6 pt-6 pb-5">
        <DialogTitle className="text-[18px]/7">{bucket ? "Edit bucket" : "Add a bucket"}</DialogTitle>
        <DialogDescription className="text-[14px]/6">
          {managed
            ? "A separate space for your media: its own files, transformations and URLs."
            : "Any S3-compatible bucket. Openinary keeps your originals and their transformations there."}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-5 px-6 pb-6">
        {managed && (
          // biome-ignore lint/a11y/useSemanticElements: a pair of toggles
          <div role="group" aria-label="Where files live" className="ds-segments w-full! *:flex-1 *:justify-center">
            <button type="button" aria-pressed={isManaged} onClick={() => setKind("managed")}>
              <SolarBuckets className="size-4" />
              Managed by Openinary
            </button>
            <button type="button" aria-pressed={!isManaged} onClick={() => setKind("external")}>
              <CloudIcon className="size-4" />
              Your own bucket
            </button>
          </div>
        )}

        {isManaged && (
          <p className="text-[13px]/5 text-ds-muted">
            Openinary stores the files for you{managed?.region ? ` in ${managed.region}` : ""}. They
            count towards your plan's storage.
          </p>
        )}

        {locked && (
          <div className="space-y-3 rounded-[12px] bg-ds-active px-4 py-3.5">
            <p className="text-[13px]/5 text-ds-muted">
              Keep your originals in your own S3 bucket (AWS, Cloudflare R2, Backblaze, Hetzner
              and others) while Openinary transforms and delivers them. Their storage stays on
              your provider's bill, not ours. This comes with pay as you go.
            </p>
            <Button type="button" size="sm" onClick={managed?.onUpgrade}>
              Enable pay as you go
            </Button>
          </div>
        )}

        {!isManaged && !locked && (
        <>
        <fieldset className="space-y-2">
          <legend className={cn("mb-2", settingsFieldLabelClass)}>Provider</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PROVIDERS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === provider.id}
                onClick={() => set({ provider: p.id, customEndpoint: null })}
                className={cn(
                  "flex h-11 cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 text-left font-medium text-[13px] transition-colors",
                  p.id === provider.id
                    ? "border-ds-border-strong bg-ds-active text-ds-text"
                    : "border-ds-border text-ds-muted hover:border-ds-border-hover hover:text-ds-text",
                )}
              >
                {p.icon}
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>

        {provider.id !== "other" && !provider.fixedRegion && (
          <Field label={provider.regionLabel}>
            <Input
              className="font-mono"
              placeholder={provider.regionPlaceholder}
              value={draft.region}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => set({ region: e.target.value })}
            />
          </Field>
        )}

        {showEndpointField ? (
          <Field
            label="Endpoint"
            hint={provider.id !== "other" ? <TextButton onClick={() => set({ customEndpoint: null })}>Use the {provider.label} endpoint</TextButton> : undefined}
          >
            <Input
              className="font-mono"
              placeholder="https://s3.example.com"
              value={draft.customEndpoint ?? ""}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => set({ customEndpoint: e.target.value })}
            />
          </Field>
        ) : (
          <p className="-mt-3 text-[13px]/5 text-ds-muted">
            Sends to{" "}
            <span className="font-mono">
              {endpoint ? hostOf(endpoint) : region ? `s3.${region}.amazonaws.com` : "…"}
            </span>
            {" · "}
            <TextButton onClick={() => set({ customEndpoint: endpoint ?? "" })}>Change endpoint</TextButton>
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bucket">
            <Input
              className="font-mono"
              placeholder="my-media"
              value={draft.bucketName}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => set({ bucketName: e.target.value })}
            />
          </Field>
          <Field label="Folder" optional>
            <Input
              className="font-mono"
              placeholder="openinary"
              value={draft.prefix}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => set({ prefix: e.target.value })}
            />
          </Field>
          <Field label="Access key">
            <Input
              className="font-mono"
              placeholder={bucket ? bucket.accessKeyHint : undefined}
              value={draft.accessKeyId}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => set({ accessKeyId: e.target.value })}
            />
          </Field>
          <Field label="Secret key">
            <Input
              className="font-mono"
              type="password"
              placeholder={bucket ? "Unchanged" : undefined}
              value={draft.secretAccessKey}
              autoComplete="new-password"
              spellCheck={false}
              onChange={(e) => set({ secretAccessKey: e.target.value })}
            />
          </Field>
        </div>
        <p className="-mt-2 text-[13px]/5 text-ds-muted">
          {bucket && connectionChanged && !keysGiven
            ? "Changing the connection needs both keys again: the secret key is never sent back to the browser."
            : "Use keys that can only reach this bucket. Saving uploads a small test file to check they work. The secret key is stored encrypted and never shown again."}
        </p>

        </>
        )}

        {!locked && (
        <Field label="Name">
          <Input
            maxLength={60}
            placeholder={isManaged ? "Staging" : provider.label}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </Field>
        )}

        {!locked && extra}

        {error && (
          <p role="alert" className="rounded-[10px] bg-ds-red/10 px-3 py-2 text-[13px]/5 text-ds-red">
            {error}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2 border-ds-divider border-t px-6 py-4">
        <Button type="button" variant="ghost" onClick={onDone} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={!ready} className="min-w-[96px]">
          {saving ? <Spinner className="size-4" /> : bucket ? "Save" : "Set it up"}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  optional,
  hint,
  children,
}: {
  label: string;
  optional?: boolean;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is `children`
    <label className="block space-y-1.5">
      <span className={cn("block", settingsFieldLabelClass)}>
        {label}
        {optional && <span className="ml-1.5 font-normal text-ds-faint">optional</span>}
      </span>
      {children}
      {hint && <span className="block text-[13px]/5">{hint}</span>}
    </label>
  );
}

const TextButton = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <button
    type="button"
    onClick={onClick}
    className="cursor-pointer font-medium text-ds-text underline-offset-2 hover:underline"
  >
    {children}
  </button>
);
