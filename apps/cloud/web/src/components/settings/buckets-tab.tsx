"use client";

import { BucketDialog, type BucketChange, providerById } from "@openinary/dashboard";
import {
  DefaultDialog,
  DeleteConfirmDialog,
  formatFileSize,
  SettingsList,
  SettingsSection,
  Spinner,
} from "@openinary/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BucketAvatar } from "@/components/bucket-avatar";
import { useSettingsPage } from "@/components/settings/use-settings-page";
import { useBucketSwitch } from "@/components/sidebar/bucket-switch-context";
import { useAccount } from "@/hooks/use-account";
import { Button } from "@openinary/dashboard/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@openinary/dashboard/ui/dropdown-menu";
import { Input } from "@openinary/dashboard/ui/input";
import { Skeleton } from "skullet/react";
import { orpc } from "@/utils/orpc";

// Not an oRPC procedure: the sweep needs the Worker's R2/KV bindings, which
// the oRPC context has no access to (see the route's comment in
// apps/cloud/server/worker/app.ts). For a bucket in the customer's own storage
// it only disconnects: their files stay where they are.
async function deleteBucketRequest(bucketId: string) {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SERVER_URL}/buckets/${bucketId}`,
    { method: "DELETE", credentials: "include" },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(body?.message ?? "Failed to delete bucket");
  }
}

type CloudBucket = NonNullable<
  ReturnType<typeof useQuery<Awaited<ReturnType<typeof orpc.bucket.list.call>>>>["data"]
>[number];

/**
 * The footprint is a cached snapshot, only ever written by POST
 * /storage/stats/recalculate (see the Storage tab), so a bucket reads empty
 * until it has been measured once, hence "Empty" rather than a bare size.
 */
function describe(bucket: CloudBucket): string {
  const c = bucket.connection;
  if (c) {
    const where = c.prefix ? `${c.bucketName}/${c.prefix}` : c.bucketName;
    let host = `s3.${c.region}.amazonaws.com`;
    try {
      if (c.endpoint) host = new URL(c.endpoint).host;
    } catch {}
    return [where, host, c.accessKeyHint].join(" · ");
  }
  if (bucket.storageFileCount === 0) return "Empty · 0 B";
  return `${formatFileSize(bucket.storageBytes)} · ${bucket.storageFileCount} ${
    bucket.storageFileCount === 1 ? "file" : "files"
  }`;
}

/** The shape the shared dialog edits from. */
const asView = (bucket: CloudBucket) =>
  bucket.connection && {
    id: bucket.id,
    name: bucket.name,
    source: "dashboard" as const,
    provider: providerById(bucket.connection.provider).id,
    endpoint: bucket.connection.endpoint,
    region: bucket.connection.region ?? "auto",
    bucketName: bucket.connection.bucketName ?? "",
    prefix: bucket.connection.prefix,
    publicUrl: null,
    accessKeyHint: bucket.connection.accessKeyHint,
    isDefault: false,
    createdAt: bucket.createdAt,
  };

export function BucketsTab() {
  const queryClient = useQueryClient();
  const buckets = useQuery(orpc.bucket.list.queryOptions());
  const quota = useQuery(orpc.bucket.quota.queryOptions());
  const setSettingsTab = useSettingsPage();
  const { isSwitching, switchingToId, switchToBucket } = useBucketSwitch();
  // Members can switch buckets but not create, rename or delete them.
  const canManage = useAccount().can("bucket.manage");

  const [dialog, setDialog] = useState<{ editing: CloudBucket | null } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [toDelete, setToDelete] = useState<CloudBucket | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  // Both, always: the quota's `used` count moves with every create and delete.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.bucket.list.key() }),
      queryClient.invalidateQueries({ queryKey: orpc.bucket.quota.key() }),
    ]);

  const create = useMutation(orpc.bucket.create.mutationOptions());
  const connect = useMutation(orpc.bucket.connect.mutationOptions());
  const reconnect = useMutation(orpc.bucket.reconnect.mutationOptions({ onSuccess: refresh }));
  const rename = useMutation(orpc.bucket.rename.mutationOptions({ onSuccess: refresh }));

  const isOnlyBucket = buckets.data?.length === 1;
  const atLimit = !!quota.data && quota.data.used >= quota.data.limit;
  // No quota yet (loading, or it failed) means no create: an enabled button
  // would open a form the server is about to refuse.
  const canCreate = !!quota.data && !atLimit;

  const save = async (change: BucketChange) => {
    const editing = dialog?.editing;
    if (editing) {
      if ("secretAccessKey" in change) {
        await reconnect.mutateAsync({ bucketId: editing.id, ...change });
      } else {
        await rename.mutateAsync({ bucketId: editing.id, name: change.name });
      }
      toast.success("Bucket saved");
      return;
    }
    const created =
      "secretAccessKey" in change
        ? await connect.mutateAsync(change)
        : await create.mutateAsync({ name: change.name });
    await switchToBucket(created.id);
    await refresh();
    toast.success(`Switched to “${created.name}”`);
  };

  const commitRename = async (bucketId: string, original: string) => {
    const name = renameValue.trim();
    setRenamingId(null);
    if (!name || name === original) return;
    try {
      await rename.mutateAsync({ bucketId, name });
    } catch {
      toast.error("Couldn't rename bucket");
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setIsDeleting(true);
    try {
      await deleteBucketRequest(toDelete.id);
      // The keys pinned to it are gone server-side, and the storage tree still
      // holds the deleted bucket's listing if it was the active one.
      await Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: orpc.apiKey.list.key() }),
        queryClient.invalidateQueries({ queryKey: ["openinary", "storage-tree"] }),
        queryClient.invalidateQueries({ queryKey: ["openinary", "storage-folders"] }),
      ]);
      toast.success(
        toDelete.connection ? `Disconnected “${toDelete.name}”` : `Deleted “${toDelete.name}”`,
      );
      setToDelete(null);
      setConfirmName("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete bucket");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Your buckets"
        description="Each bucket has its own files, transformations and URLs. Openinary can store them, or keep them in an S3 bucket of your own."
        action={
          canManage && (
            <Button size="sm" disabled={!canCreate} onClick={() => setDialog({ editing: null })}>
              <Plus />
              Add bucket
            </Button>
          )
        }
      >
        {/* One skeleton across loading and loaded: under this id skullet
            recalls the list as it last looked, so its height never changes. */}
        <Skeleton id="buckets" loading={buckets.isLoading} label="Loading buckets">
          {buckets.isLoading ? (
            // The rows below, without their data.
            <SettingsList>
              {[0, 1].map((i) => (
                <div key={i} className="flex min-h-14 items-center gap-3.5 px-4 py-3 text-sm">
                  <span className="size-9 shrink-0 rounded-[10px]" skullet-block="" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">My bucket</p>
                    <p className="mt-0.5 text-[13px]">12 files, 4.2 MB</p>
                  </div>
                </div>
              ))}
            </SettingsList>
          ) : buckets.isError ? (
            <p className="text-destructive text-sm">Failed to load buckets.</p>
          ) : (
            <SettingsList>
              {buckets.data?.map((bucket) => (
                <div key={bucket.id} className="flex min-h-14 items-center gap-3.5 px-4 py-3 text-sm">
                  {bucket.connection ? (
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ds-field shadow-[0_0_0_1px_var(--ds-rule)]">
                      {providerById(bucket.connection.provider).icon}
                    </span>
                  ) : (
                    <BucketAvatar id={bucket.id} size={36} className="rounded-[10px]" />
                  )}
                  <div className="min-w-0 flex-1">
                    {renamingId === bucket.id ? (
                      <Input
                        autoFocus
                        value={renameValue}
                        maxLength={60}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => commitRename(bucket.id, bucket.name)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitRename(bucket.id, bucket.name);
                          if (e.key === "Escape") setRenamingId(null);
                        }}
                      />
                    ) : (
                      <p className="flex flex-wrap items-center gap-1.5 font-medium text-[13px]/5">
                        <span className="truncate">{bucket.name}</span>
                        {bucket.connection && <span className="ds-pill">Your bucket</span>}
                        {bucket.active && <span className="ds-pill ds-pill-green">Active</span>}
                      </p>
                    )}
                    <p
                      className={
                        bucket.connection
                          ? "mt-0.5 truncate font-mono text-[12px]/5 text-muted-foreground"
                          : "mt-0.5 truncate text-[13px]/5 text-muted-foreground"
                      }
                    >
                      {describe(bucket)}
                    </p>
                  </div>
                  {!bucket.active && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isSwitching}
                      onClick={() => switchToBucket(bucket.id)}
                    >
                      {switchingToId === bucket.id ? <Spinner className="size-3.5" /> : "Switch"}
                    </Button>
                  )}
                  {canManage && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={`${bucket.name} actions`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setRenamingId(bucket.id);
                            setRenameValue(bucket.name);
                          }}
                        >
                          Rename
                        </DropdownMenuItem>
                        {bucket.connection && (
                          <DropdownMenuItem onSelect={() => setDialog({ editing: bucket })}>
                            Edit connection
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={isOnlyBucket}
                          onSelect={() => setToDelete(bucket)}
                        >
                          {bucket.connection ? "Disconnect" : "Delete"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              ))}
            </SettingsList>
          )}
        </Skeleton>
        {quota.isError ? (
          <p className="text-muted-foreground text-xs">Couldn't check your plan's bucket limit.</p>
        ) : (
          <Skeleton loading={!quota.data}>
            <p className="text-[13px]/5 text-muted-foreground">
              {quota.data?.used ?? 1} of {quota.data?.limit ?? 2} buckets used on your plan.
              {atLimit && (
                <>
                  {" "}
                  <button
                    type="button"
                    className="underline underline-offset-2 hover:text-foreground"
                    onClick={() => setSettingsTab("billing")}
                  >
                    Upgrade for more
                  </button>
                  .
                </>
              )}
            </p>
          </Skeleton>
        )}
      </SettingsSection>

      <BucketDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        bucket={dialog?.editing ? asView(dialog.editing) : null}
        managed={{
          externalAllowed: !!quota.data?.external,
          onUpgrade: () => {
            setDialog(null);
            setSettingsTab("billing");
          },
        }}
        onSave={save}
      />

      {/* An external bucket: nothing of the customer's is deleted. */}
      <DeleteConfirmDialog
        isOpen={!!toDelete?.connection}
        onClose={() => setToDelete(null)}
        confirmLabel="Disconnect"
        title={`Disconnect “${toDelete?.name ?? ""}”?`}
        description="Openinary forgets this bucket, its credentials, the API keys limited to it and its cached transformations, and its URLs stop working. Nothing in your own bucket is deleted: connect it again to get its files back."
        onConfirm={handleDelete}
      />

      {/* A managed bucket: DeleteConfirmDialog has no type-to-confirm field,
          and this one is worth the friction: it takes every file with it. */}
      {toDelete && !toDelete.connection && (
        <DefaultDialog
          title={`Delete “${toDelete.name}”`}
          isOpen
          // Same width as DeleteConfirmDialog, which every other delete in the
          // app uses - this one only differs by the type-to-confirm field.
          contentClassName="max-w-[384px]"
          onClose={() => {
            if (isDeleting) return;
            setToDelete(null);
            setConfirmName("");
          }}
        >
          <div className="space-y-4">
            <p className="text-muted-foreground text-sm">
              This permanently deletes every file and folder in this bucket, all of its cached
              transformations, and any API key scoped to it. It can't be undone.
            </p>
            <label className="block space-y-1.5">
              <span className="text-muted-foreground text-xs">
                Type <span className="font-medium">{toDelete.name}</span> to confirm
              </span>
              <Input
                autoFocus
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                disabled={isDeleting}
              />
            </label>
            <div className="-mx-4 -mb-4 flex flex-row justify-end gap-2 rounded-b-lg border-t bg-muted/50 px-4 py-4">
              <Button
                variant="outline"
                size="sm"
                disabled={isDeleting}
                onClick={() => {
                  setToDelete(null);
                  setConfirmName("");
                }}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                className="min-w-[70px]"
                disabled={isDeleting || confirmName !== toDelete.name}
                onClick={handleDelete}
              >
                {isDeleting ? <Spinner size={16} /> : "Delete"}
              </Button>
            </div>
          </div>
        </DefaultDialog>
      )}
    </div>
  );
}
