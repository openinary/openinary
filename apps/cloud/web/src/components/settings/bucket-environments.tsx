"use client";

import {
  Button,
  cn,
  DefaultDialog,
  DialogFooter,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  SettingsField,
  Spinner,
} from "@openinary/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { orpc } from "@/utils/orpc";

// Environments: labels an account files its buckets under (server:
// worker/lib/environment.ts). Only the dashboard uses them.

export type Environment = { id: string; name: string; color: string };

/** Mirrors ENVIRONMENT_COLORS in the server's schema/bucket.ts. */
const DOT = {
  blue: "bg-ds-blue",
  green: "bg-ds-green",
  amber: "bg-ds-amber",
  red: "bg-ds-red",
  violet: "bg-violet-400",
  pink: "bg-pink-400",
  cyan: "bg-cyan-400",
  grey: "bg-ds-faint",
} as const;
export type EnvironmentColor = keyof typeof DOT;
export const ENVIRONMENT_COLORS = Object.keys(DOT) as EnvironmentColor[];

/** The background class of a color, grey for one this build doesn't know. */
export const colorClass = (color: string) => DOT[color as EnvironmentColor] ?? DOT.grey;

/** Offered while an account has none, so the first ones are one click. */
const SUGGESTED: { name: string; color: EnvironmentColor }[] = [
  { name: "Production", color: "blue" },
  { name: "Staging", color: "amber" },
  { name: "Development", color: "violet" },
];

export function EnvironmentDot({ color, className }: { color?: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        color ? colorClass(color) : "shadow-[inset_0_0_0_1px_var(--ds-text-faint)]",
        className,
      )}
    />
  );
}

export function useEnvironments() {
  return useQuery(orpc.bucket.environments.queryOptions());
}

const message = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

/** Every environment mutation also moves buckets around: refresh both lists. */
function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.bucket.environments.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.bucket.list.key() }),
    ]);
}

export function useSetEnvironment() {
  const refresh = useRefresh();
  const setEnvironment = useMutation(orpc.bucket.setEnvironment.mutationOptions());
  const create = useMutation(orpc.bucket.createEnvironment.mutationOptions());
  return {
    /** Files the bucket under `environmentId`, or a new environment created first. */
    assign: async (
      bucketId: string,
      target: string | null | { name: string; color: EnvironmentColor },
    ) => {
      try {
        const environmentId =
          target && typeof target === "object" ? (await create.mutateAsync(target)).id : target;
        await setEnvironment.mutateAsync({ bucketId, environmentId });
        await refresh();
      } catch (error) {
        await refresh();
        toast.error(message(error, "Couldn't change the environment"));
      }
    },
  };
}

/**
 * The menu behind a bucket's environment: pick one, none, or create one.
 * `children` is the trigger. Read-only (no menu) for members.
 */
export function EnvironmentMenu({
  bucketId,
  environmentId,
  environments,
  canManage,
  align = "start",
  children,
}: {
  bucketId: string;
  environmentId: string | null;
  environments: Environment[];
  canManage: boolean;
  align?: "start" | "end";
  children: React.ReactNode;
}) {
  const { assign } = useSetEnvironment();
  const [creating, setCreating] = useState(false);
  if (!canManage) return <>{children}</>;
  return (
    // React events bubble out of portals along the component tree: without
    // this, a pick in the menu or the dialog would also click the table row.
    // biome-ignore lint/a11y/noStaticElementInteractions: only stops propagation
    // biome-ignore lint/a11y/useKeyWithClickEvents: only stops propagation
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
        <DropdownMenuContent align={align} className="min-w-48">
          <DropdownMenuLabel>Environment</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={environmentId ?? ""}
            onValueChange={(value) => assign(bucketId, value || null)}
          >
            {environments.map((e) => (
              <DropdownMenuRadioItem key={e.id} value={e.id}>
                <EnvironmentDot color={e.color} />
                {e.name}
              </DropdownMenuRadioItem>
            ))}
            {environments.length > 0 && (
              <DropdownMenuRadioItem value="">
                <EnvironmentDot />
                None
              </DropdownMenuRadioItem>
            )}
          </DropdownMenuRadioGroup>
          {environments.length === 0 &&
            SUGGESTED.map((s) => (
              <DropdownMenuItem key={s.name} onSelect={() => assign(bucketId, s)}>
                <EnvironmentDot color={s.color} />
                {s.name}
              </DropdownMenuItem>
            ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus />
            New environment
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NewEnvironmentDialog
        open={creating}
        onOpenChange={setCreating}
        onCreate={(input) => assign(bucketId, input)}
      />
    </span>
  );
}

function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: EnvironmentColor) => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a row of toggles
    <div role="group" aria-label="Color" className="flex items-center gap-2">
      {ENVIRONMENT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={color}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
          className="flex size-6 cursor-pointer items-center justify-center rounded-full aria-pressed:shadow-[0_0_0_1.5px_var(--ds-text)]"
        >
          <EnvironmentDot color={color} className="size-3" />
        </button>
      ))}
    </div>
  );
}

/** Name and color; `onCreate` does the saving, so this works with or without a bucket. */
export function NewEnvironmentDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: { name: string; color: EnvironmentColor }) => Promise<unknown>;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<EnvironmentColor>("blue");
  const [saving, setSaving] = useState(false);
  const close = () => {
    onOpenChange(false);
    setName("");
    setColor("blue");
  };
  const submit = async () => {
    if (!name.trim()) return;
    setSaving(true);
    await onCreate({ name: name.trim(), color });
    setSaving(false);
    close();
  };
  return (
    <DefaultDialog
      title="New environment"
      isOpen={open}
      onClose={close}
      contentClassName="max-w-[384px]"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-[13px]/5 text-ds-muted">
          A label to group buckets, like Production or Client A.
        </p>
        <SettingsField label="Name">
          <Input
            autoFocus
            maxLength={24}
            placeholder="Preview"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </SettingsField>
        <SettingsField label="Color">
          <ColorPicker value={color} onChange={setColor} />
        </SettingsField>
        <DialogFooter className="-mx-4 -mb-4 rounded-b-lg border-t bg-muted/50 px-4 py-4">
          <Button type="button" variant="outline" size="sm" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" className="min-w-[70px]" disabled={saving || !name.trim()}>
            {saving ? <Spinner size={16} /> : "Create"}
          </Button>
        </DialogFooter>
      </form>
    </DefaultDialog>
  );
}

type Draft = Environment & { color: EnvironmentColor; isNew?: boolean };

/**
 * Rename, recolor, add and delete environments in one go. Saving sends only
 * what changed; deleting one leaves its buckets without an environment.
 */
export function ManageEnvironmentsDialog({
  open,
  onOpenChange,
  environments,
  countOf,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  environments: Environment[];
  countOf: (environmentId: string) => number;
}) {
  return (
    <DefaultDialog
      title="Environments"
      isOpen={open}
      onClose={() => onOpenChange(false)}
      contentClassName="max-w-[440px]"
    >
      {/* Remounted per open, so each one starts from the saved list. */}
      {open && (
        <ManageForm
          environments={environments}
          countOf={countOf}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DefaultDialog>
  );
}

function ManageForm({
  environments,
  countOf,
  onDone,
}: {
  environments: Environment[];
  countOf: (environmentId: string) => number;
  onDone: () => void;
}) {
  const refresh = useRefresh();
  const create = useMutation(orpc.bucket.createEnvironment.mutationOptions());
  const update = useMutation(orpc.bucket.updateEnvironment.mutationOptions());
  const remove = useMutation(orpc.bucket.deleteEnvironment.mutationOptions());
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    environments.map((e) => ({ ...e, color: e.color as EnvironmentColor })),
  );
  const [saving, setSaving] = useState(false);
  const edit = (id: string, change: Partial<Draft>) =>
    setDrafts((all) => all.map((d) => (d.id === id ? { ...d, ...change } : d)));

  const save = async () => {
    setSaving(true);
    try {
      // Deletes first, so a new environment can take a deleted one's name.
      for (const e of environments) {
        if (!drafts.some((d) => d.id === e.id)) await remove.mutateAsync({ environmentId: e.id });
      }
      for (const d of drafts) {
        const name = d.name.trim();
        if (d.isNew) {
          if (name) await create.mutateAsync({ name, color: d.color });
          continue;
        }
        const was = environments.find((e) => e.id === d.id);
        if (!was || !name || (was.name === name && was.color === d.color)) continue;
        await update.mutateAsync({
          environmentId: d.id,
          ...(was.name !== name && { name }),
          ...(was.color !== d.color && { color: d.color }),
        });
      }
      toast.success("Environments saved");
      onDone();
    } catch (error) {
      toast.error(message(error, "Couldn't save the environments"));
    } finally {
      await refresh();
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <p className="text-[13px]/5 text-ds-muted">
        Group buckets the way your team works. Deleting an environment leaves its buckets
        without one.
      </p>
      <div className="space-y-2">
        {drafts.map((d) => {
          const count = d.isNew ? 0 : countOf(d.id);
          return (
            <div key={d.id} className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`${d.name || "New environment"} color`}>
                    <EnvironmentDot color={d.color} className="size-2.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="p-2">
                  <ColorPicker value={d.color} onChange={(color) => edit(d.id, { color })} />
                </DropdownMenuContent>
              </DropdownMenu>
              <Input
                className="h-8 flex-1"
                maxLength={24}
                value={d.name}
                autoFocus={d.isNew}
                placeholder="Name"
                aria-label="Environment name"
                onChange={(e) => edit(d.id, { name: e.target.value })}
              />
              <span className="w-[4.5rem] shrink-0 text-right text-[12px] text-ds-faint tabular-nums">
                {count ? `${count} ${count === 1 ? "bucket" : "buckets"}` : "Unused"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-ds-muted"
                aria-label={`Delete ${d.name}`}
                onClick={() => setDrafts((all) => all.filter((x) => x.id !== d.id))}
              >
                <Trash2 />
              </Button>
            </div>
          );
        })}
        {drafts.length === 0 && (
          <p className="py-2 text-[13px]/5 text-ds-faint">No environment yet.</p>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-ml-2"
        onClick={() =>
          setDrafts((all) => [
            ...all,
            {
              id: crypto.randomUUID(),
              name: "",
              color: ENVIRONMENT_COLORS[all.length % ENVIRONMENT_COLORS.length],
              isNew: true,
            },
          ])
        }
      >
        <Plus />
        Add environment
      </Button>
      <DialogFooter className="-mx-4 -mb-4 rounded-b-lg border-t bg-muted/50 px-4 py-4">
        <Button type="button" variant="outline" size="sm" onClick={onDone} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" size="sm" className="min-w-[70px]" disabled={saving}>
          {saving ? <Spinner size={16} /> : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
