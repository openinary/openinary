"use client";

import { cn, DeleteConfirmDialog, SettingsList, SettingsSection } from "@openinary/ui";
import { ArrowRight, HardDrive, MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { Button } from "../../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu";
import { BucketDialog } from "./bucket-dialog";
import { CloudIcon, PROVIDERS, providerById } from "./providers";
import { type BucketView, useBucketMutations, useBuckets } from "./use-buckets";

/**
 * The buckets page: where files can live, which one the dashboard is
 * browsing, and (for whoever may manage settings) connecting, editing,
 * making default and disconnecting them.
 *
 * `active` is the bucket being browsed, null for the default one. `onBrowse`
 * gets `stay` when the switch follows a change made here (a new default, a
 * disconnected bucket) rather than a Browse click: no need to leave the page.
 */
export function BucketsPanel({
  active,
  onBrowse,
  canManage,
}: {
  active: string | null;
  onBrowse: (id: string | null, stay?: boolean) => void;
  canManage: boolean;
}) {
  const { data: buckets, isLoading, isError } = useBuckets();
  const mutations = useBucketMutations();
  const [editing, setEditing] = useState<BucketView | null | undefined>(undefined);
  const [confirm, setConfirm] = useState<{ kind: "default" | "disconnect"; bucket: BucketView } | null>(null);

  const list = buckets ?? [];
  const connected = list.filter((b) => b.source === "dashboard");
  const hasEnv = list.some((b) => b.source === "env");
  // With neither STORAGE_* nor a default bucket, the root serves local disk.
  const localIsDefault = !isLoading && !list.some((b) => b.isDefault);
  const browsing = (bucket: BucketView | null) =>
    bucket === null
      ? active === null && localIsDefault
      : active === bucket.id || (bucket.isDefault && active === null);

  const openDialog = () => setEditing(null);

  return (
    <>
      {canManage && !isLoading && connected.length === 0 && (
        <section className="space-y-3">
          <div>
            <h3 className="font-medium text-[14px]/5">Where should your files go?</h3>
            <p className="mt-0.5 text-[13px]/5 text-ds-muted text-pretty">
              A bucket you own, so your media outlives this server. Connect it here, then
              browse it from the sidebar or make it the default.
            </p>
          </div>
          <div className="ds-tile-inner">
            <button
              type="button"
              onClick={openDialog}
              className="group flex w-full cursor-pointer items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-ds-row-hover"
            >
              <IconTile>
                <CloudIcon className="size-[18px] text-ds-muted" />
              </IconTile>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-[14px]/5">S3 bucket</span>
                <span className="block text-[13px]/5 text-ds-muted">
                  AWS, Cloudflare R2, Backblaze, Hetzner or any S3-compatible storage
                </span>
              </span>
              <span className="hidden items-center gap-2.5 opacity-70 grayscale transition group-hover:opacity-100 group-hover:grayscale-0 sm:flex">
                {PROVIDERS.filter((p) => p.id !== "aws" && p.id !== "other").map((p) => (
                  <span key={p.id}>{p.icon}</span>
                ))}
              </span>
              <ArrowRight className="size-4 text-ds-muted transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </section>
      )}

      <SettingsSection
        title="Your buckets"
        description="Each one has its own files, transformations and URLs."
        action={
          canManage && (
            <Button size="sm" onClick={openDialog}>
              <Plus />
              Add bucket
            </Button>
          )
        }
      >
        {isError ? (
          <p className="text-[13px] text-ds-red">Could not load the buckets.</p>
        ) : (
          <Skeleton loading={isLoading} label="Loading the buckets">
            <SettingsList>
              {(isLoading || localIsDefault) && (
                <Row
                  icon={<HardDrive className="size-[18px] text-ds-muted" />}
                  name="This server's disk"
                  detail="The API's public/ folder. Lost with the server unless it sits on a backed-up volume."
                  prose
                  pills={["Default"]}
                  browsing={browsing(null)}
                  onBrowse={() => onBrowse(null)}
                />
              )}
              {list.map((bucket) => (
                <Row
                  key={bucket.id}
                  icon={bucket.source === "env" ? <CloudIcon className="size-[18px] text-ds-muted" /> : providerById(bucket.provider).icon}
                  name={bucket.name}
                  detail={describe(bucket)}
                  pills={[
                    ...(bucket.isDefault ? ["Default"] : []),
                    ...(bucket.source === "env" ? ["STORAGE_* variables"] : []),
                  ]}
                  browsing={browsing(bucket)}
                  onBrowse={() => onBrowse(bucket.isDefault ? null : bucket.id)}
                  menu={
                    canManage && bucket.source === "dashboard" ? (
                      <>
                        {!bucket.isDefault && !hasEnv && (
                          <DropdownMenuItem onSelect={() => setConfirm({ kind: "default", bucket })}>
                            Make default
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => setEditing(bucket)}>Edit</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setConfirm({ kind: "disconnect", bucket })}
                        >
                          Disconnect
                        </DropdownMenuItem>
                      </>
                    ) : null
                  }
                />
              ))}
            </SettingsList>
          </Skeleton>
        )}
        {hasEnv && canManage && (
          <p className="text-[13px]/5 text-ds-muted">
            The bucket in your STORAGE_* variables is the default while they are set. Connect
            others here to keep them apart.
          </p>
        )}
      </SettingsSection>

      <BucketDialog
        open={editing !== undefined}
        onOpenChange={(open) => !open && setEditing(undefined)}
        bucket={editing ?? null}
        onSave={async (change) => {
          if (editing) {
            await mutations.update.mutateAsync({ id: editing.id, change });
            toast.success("Bucket saved");
          } else {
            const { bucket } = await mutations.create.mutateAsync(change as Parameters<typeof mutations.create.mutateAsync>[0]);
            toast.success(`${bucket.name} is connected`, {
              action: { label: "Browse", onClick: () => onBrowse(bucket.id) },
            });
          }
        }}
      />

      <DeleteConfirmDialog
        isOpen={confirm?.kind === "default"}
        onClose={() => setConfirm(null)}
        variant="default"
        confirmLabel="Make default"
        title={`Make ${confirm?.bucket.name ?? "this bucket"} the default?`}
        description={
          localIsDefault
            ? "URLs without /b/ will read from this bucket. Files on this server's disk stay there, but the dashboard stops showing them while another bucket is the default."
            : "URLs without /b/ will read from this bucket instead of the current default. Nothing is moved."
        }
        onConfirm={async () => {
          if (!confirm) return;
          await mutations.makeDefault.mutateAsync(confirm.bucket.id);
          onBrowse(null, true);
          setConfirm(null);
          toast.success(`${confirm.bucket.name} is the default bucket`);
        }}
      />

      <DeleteConfirmDialog
        isOpen={confirm?.kind === "disconnect"}
        onClose={() => setConfirm(null)}
        confirmLabel="Disconnect"
        title={`Disconnect ${confirm?.bucket.name ?? "this bucket"}?`}
        description="Openinary forgets this bucket, its credentials and the API keys limited to it, and its URLs stop working. Nothing in the bucket is deleted: connect it again to get its files back."
        onConfirm={async () => {
          if (!confirm) return;
          await mutations.disconnect.mutateAsync(confirm.bucket.id);
          if (browsing(confirm.bucket)) onBrowse(null, true);
          setConfirm(null);
          toast.success(`${confirm.bucket.name} is disconnected`);
        }}
      />
    </>
  );
}

/** "media/site · fsn1.your-objectstorage.com · …ABCD" */
function describe(bucket: BucketView): string {
  const where = bucket.prefix ? `${bucket.bucketName}/${bucket.prefix}` : bucket.bucketName;
  let host = `s3.${bucket.region}.amazonaws.com`;
  if (bucket.endpoint) {
    try {
      host = new URL(bucket.endpoint).host;
    } catch {
      host = bucket.endpoint;
    }
  }
  return [where, host, bucket.accessKeyHint].join(" · ");
}

function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ds-field shadow-[0_0_0_1px_var(--ds-rule)]">
      {children}
    </span>
  );
}

function Row({
  icon,
  name,
  detail,
  pills,
  browsing,
  onBrowse,
  menu,
  prose,
}: {
  icon: React.ReactNode;
  name: string;
  detail: string;
  /** A sentence rather than a bucket path: not set in mono. */
  prose?: boolean;
  pills: string[];
  browsing: boolean;
  onBrowse: () => void;
  menu?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-14 items-center gap-3.5 px-4 py-3">
      <IconTile>{icon}</IconTile>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 font-medium text-[13px]/5">
          <span className="truncate">{name}</span>
          {pills.map((pill) => (
            <span key={pill} className="ds-pill">
              {pill}
            </span>
          ))}
          {browsing && <span className="ds-pill ds-pill-green">Browsing</span>}
        </p>
        <p className={cn("mt-0.5 truncate text-ds-muted", prose ? "text-[13px]/5" : "font-mono text-[12px]/5")}>
          {detail}
        </p>
      </div>
      {!browsing && (
        <Button variant="ghost" size="sm" onClick={onBrowse}>
          Browse
        </Button>
      )}
      {menu && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`${name} actions`} className={cn("size-8")}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">{menu}</DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
