"use client";

import {
  Button,
  cn,
  DeleteConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  formatFileSize,
  Input,
  useOpeninary,
} from "@openinary/ui";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, ArrowRight, HardDrive, ListFilter, MoreHorizontal, Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { BucketDialog } from "./bucket-dialog";
import { CloudIcon, PROVIDERS, providerById } from "./providers";
import { type BucketStorage, CopyValue, StorageMeter } from "./storage-meter";
import { type BucketView, useBucketMutations, useBuckets } from "./use-buckets";

/** "disk" is the API's public/ folder, a row of its own when it is the default. */
type Target = BucketView | "disk";

type SortKey = "name" | "provider" | "files" | "storage";
const SORTS: [SortKey, string][] = [
  ["name", "Name"],
  ["provider", "Provider"],
  ["files", "Files"],
  ["storage", "Storage"],
];

const idOf = (t: Target) => (t === "disk" ? "disk" : t.id);
const nameOf = (t: Target) => (t === "disk" ? "This server's disk" : t.name);
const providerOf = (t: Target) => (t === "disk" ? "disk" : t.source === "env" ? "env" : providerById(t.provider).id);
const providerLabel = (id: string) =>
  id === "disk" ? "This server" : id === "env" ? "S3 (STORAGE_*)" : providerById(id).label;

function ProviderMark({ id, large }: { id: string; large?: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-ds-field shadow-[0_0_0_1px_var(--ds-rule)]",
        large ? "size-9 rounded-[10px] [&_svg]:size-[18px]!" : "size-6 rounded-[7px] [&_svg]:size-3.5!",
      )}
    >
      {id === "disk" ? (
        <HardDrive className="text-ds-muted" />
      ) : id === "env" ? (
        <CloudIcon className="text-ds-muted" />
      ) : (
        providerById(id).icon
      )}
    </span>
  );
}

/**
 * Each bucket's /storage routes: the default one (or the disk) at the API's
 * root, the others under /b/{id}. The dashboard's own base follows the bucket
 * it browses, so the root is that base without its /b/{id}.
 */
function useStorageBase() {
  const { apiBaseUrl } = useOpeninary();
  const root = apiBaseUrl.replace(/\/b\/[^/]+\/?$/, "");
  return (t: Target) => (t === "disk" || t.isDefault ? root : `${root}/b/${t.id}`);
}

type StatsBody = {
  storage: { size: number; fileCount: number };
  cache: { size: number; fileCount: number };
  updatedAt?: string;
};
const toStorage = (body: StatsBody): BucketStorage => ({
  storageBytes: body.storage.size,
  storageFileCount: body.storage.fileCount,
  cacheBytes: body.cache.size,
  cacheFileCount: body.cache.fileCount,
  updatedAt: body.updatedAt ?? null,
});
// The key @openinary/ui's useStorageStats uses, so both read one cache.
const statsKey = (base: string) => ["openinary", "storage-stats", base];

/**
 * The buckets page: where files can live, what each one stores, which one the
 * dashboard is browsing, and (for whoever may manage settings) connecting,
 * editing, making default and disconnecting them.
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
  const { fetch } = useOpeninary();
  const baseOf = useStorageBase();
  const mutations = useBucketMutations();
  const [editing, setEditing] = useState<BucketView | null | undefined>(undefined);
  const [confirm, setConfirm] = useState<{ kind: "default" | "disconnect"; bucket: BucketView } | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState<string[]>([]);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "name", desc: false });

  const list = buckets ?? [];
  const connected = list.filter((b) => b.source === "dashboard");
  const hasEnv = list.some((b) => b.source === "env");
  // With neither STORAGE_* nor a default bucket, the root serves local disk.
  const localIsDefault = !isLoading && !list.some((b) => b.isDefault);
  const all: Target[] = [...(localIsDefault ? (["disk"] as const) : []), ...list];
  const browsing = (t: Target) =>
    t === "disk" ? active === null && localIsDefault : active === t.id || (t.isDefault && active === null);
  const browse = (t: Target) => onBrowse(t === "disk" || t.isDefault ? null : t.id);

  // GET /storage/stats is a cheap read once a bucket was measured; the first
  // one ever measures it.
  const stats = useQueries({
    queries: all.map((t) => ({
      queryKey: statsKey(baseOf(t)),
      queryFn: async () => {
        const res = await fetch(`${baseOf(t)}/storage/stats`);
        if (!res.ok) throw new Error("Could not load the storage");
        return (await res.json()) as StatsBody;
      },
    })),
  });
  const storageOf = (t: Target) => {
    const data = stats[all.indexOf(t)]?.data;
    return data ? toStorage(data) : null;
  };

  const usedProviders = [...new Set(all.map(providerOf))];
  const toggle = (values: string[], value: string) =>
    values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
  const sortBy = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key === "files" || key === "storage" }));

  const needle = query.trim().toLowerCase();
  const rows = all
    .filter((t) => !needle || [nameOf(t), t === "disk" ? "" : t.bucketName].some((v) => v.toLowerCase().includes(needle)))
    .filter((t) => providerFilter.length === 0 || providerFilter.includes(providerOf(t)))
    .sort((a, b) => {
      const sa = storageOf(a);
      const sb = storageOf(b);
      const order =
        sort.key === "files"
          ? (sa?.storageFileCount ?? -1) - (sb?.storageFileCount ?? -1)
          : sort.key === "storage"
            ? (sa?.storageBytes ?? -1) - (sb?.storageBytes ?? -1)
            : sort.key === "provider"
              ? providerLabel(providerOf(a)).localeCompare(providerLabel(providerOf(b)))
              : nameOf(a).localeCompare(nameOf(b));
      return sort.desc ? -order : order;
    });
  const filtered = needle !== "" || providerFilter.length > 0;
  const details = all.find((t) => idOf(t) === detailsId) ?? null;

  const openDialog = () => setEditing(null);

  const menuFor = (bucket: BucketView) =>
    canManage && bucket.source === "dashboard" ? (
      <>
        {!bucket.isDefault && !hasEnv && (
          <DropdownMenuItem onSelect={() => setConfirm({ kind: "default", bucket })}>Make default</DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setEditing(bucket)}>Edit</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => setConfirm({ kind: "disconnect", bucket })}>
          Disconnect
        </DropdownMenuItem>
      </>
    ) : null;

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

      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full max-w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ds-faint" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search buckets"
              aria-label="Search buckets"
              className="h-8 pl-8"
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <ListFilter />
                Filter
                {providerFilter.length > 0 && (
                  <span className="rounded-[5px] bg-ds-active px-1.5 text-[11px]/4 text-ds-text tabular-nums">
                    {providerFilter.length}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-52">
              <DropdownMenuLabel>Provider</DropdownMenuLabel>
              {usedProviders.map((id) => (
                <DropdownMenuCheckboxItem
                  key={id}
                  checked={providerFilter.includes(id)}
                  onSelect={(ev) => ev.preventDefault()}
                  onCheckedChange={() => setProviderFilter((f) => toggle(f, id))}
                >
                  <ProviderMark id={id} />
                  {providerLabel(id)}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <ArrowDownUp />
                Sort by
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup value={sort.key} onValueChange={(key) => sortBy(key as SortKey)}>
                {SORTS.map(([key, label]) => (
                  <DropdownMenuRadioItem key={key} value={key}>
                    {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          {providerFilter.map((id) => (
            <span key={id} className="ds-pill gap-1.5 pr-1">
              {providerLabel(id)}
              <button
                type="button"
                aria-label="Remove filter"
                onClick={() => setProviderFilter((f) => f.filter((x) => x !== id))}
                className="flex size-4 cursor-pointer items-center justify-center rounded-full text-ds-faint hover:text-ds-text"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          <span className="ml-auto text-[13px] text-ds-faint tabular-nums">
            {filtered ? `${rows.length} of ${all.length}` : all.length} {all.length === 1 ? "bucket" : "buckets"}
          </span>
          {canManage && (
            <Button size="sm" onClick={openDialog}>
              <Plus />
              Add bucket
            </Button>
          )}
        </div>

        {isError ? (
          <p className="text-[13px] text-ds-red">Could not load the buckets.</p>
        ) : (
          <Skeleton loading={isLoading} label="Loading the buckets">
            <div className="ds-tile">
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]/5">
                  <thead className="text-left">
                    <tr>
                      <SortHeader label="Bucket" sortKey="name" sort={sort} onSort={sortBy} />
                      <SortHeader label="Provider" sortKey="provider" sort={sort} onSort={sortBy} />
                      <th className="h-9 px-4 font-medium text-ds-muted shadow-[inset_0_-1px_0_var(--ds-rule)]">Region</th>
                      <SortHeader label="Files" sortKey="files" sort={sort} onSort={sortBy} right />
                      <SortHeader label="Storage" sortKey="storage" sort={sort} onSort={sortBy} right />
                      <th className="w-12 shadow-[inset_0_-1px_0_var(--ds-rule)]" />
                    </tr>
                  </thead>
                  <tbody>
                    {(isLoading ? (["disk"] as Target[]) : rows).map((t) => {
                      const storage = storageOf(t);
                      const menu = t === "disk" ? null : menuFor(t);
                      return (
                        <tr
                          key={idOf(t)}
                          onClick={() => setDetailsId(idOf(t))}
                          className="cursor-pointer shadow-[inset_0_-1px_0_var(--ds-rule)] last:shadow-none hover:bg-ds-row-hover"
                        >
                          <td className="max-w-72 px-4 py-2.5">
                            <button
                              type="button"
                              className="block max-w-full cursor-pointer text-left"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDetailsId(idOf(t));
                              }}
                            >
                              <span className="flex items-center gap-1.5 font-medium">
                                <span className="truncate">{nameOf(t)}</span>
                                <Pills target={t} browsing={browsing(t)} />
                              </span>
                              <span className="block truncate font-mono text-[12px]/5 text-ds-faint">{where(t)}</span>
                            </button>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="flex items-center gap-2 whitespace-nowrap text-ds-secondary">
                              <ProviderMark id={providerOf(t)} />
                              {providerLabel(providerOf(t))}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[12px] text-ds-secondary">
                            {t === "disk" ? "—" : regionOf(t)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {storage ? storage.storageFileCount.toLocaleString("en-US") : <Faint />}
                          </td>
                          <td className="whitespace-nowrap px-4 py-2.5 text-right text-ds-muted tabular-nums">
                            {storage ? formatFileSize(storage.storageBytes) : <Faint />}
                          </td>
                          <td className="pr-2 text-right">
                            {menu && (
                              // Its portal's clicks bubble through React to the row.
                              <span className="contents" onClick={(e) => e.stopPropagation()}>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" aria-label={`${nameOf(t)} actions`} className="size-8">
                                      <MoreHorizontal />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">{menu}</DropdownMenuContent>
                                </DropdownMenu>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {!isLoading && rows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-ds-muted">
                          No bucket matches these filters.{" "}
                          <button
                            type="button"
                            className="cursor-pointer font-medium text-ds-text underline-offset-2 hover:underline"
                            onClick={() => {
                              setQuery("");
                              setProviderFilter([]);
                            }}
                          >
                            Clear filters
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </Skeleton>
        )}
        {hasEnv && canManage && (
          <p className="text-[13px]/5 text-ds-muted">
            The bucket in your STORAGE_* variables is the default while they are set. Connect
            others here to keep them apart.
          </p>
        )}
      </div>

      <BucketDetails
        target={details}
        base={details ? baseOf(details) : ""}
        browsing={!!details && browsing(details)}
        canManage={canManage}
        canMakeDefault={!hasEnv}
        onClose={() => setDetailsId(null)}
        onBrowse={(t) => {
          setDetailsId(null);
          browse(t);
        }}
        onEdit={(b) => {
          setDetailsId(null);
          setEditing(b);
        }}
        onConfirm={(kind, bucket) => {
          setDetailsId(null);
          setConfirm({ kind, bucket });
        }}
      />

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

const regionOf = (b: BucketView) => (!b.region || b.region === "auto" ? "auto" : b.region);
/** Where its files are: the folder in the bucket, or the API's own. */
const where = (t: Target) =>
  t === "disk" ? "public/ on the API server" : t.prefix ? `${t.bucketName}/${t.prefix}` : t.bucketName;

function Faint() {
  return <span className="text-ds-faint">—</span>;
}

function Pills({ target, browsing }: { target: Target; browsing: boolean }) {
  return (
    <>
      {(target === "disk" || target.isDefault) && <span className="ds-pill">Default</span>}
      {target !== "disk" && target.source === "env" && <span className="ds-pill">STORAGE_* variables</span>}
      {browsing && <span className="ds-pill ds-pill-green">Browsing</span>}
    </>
  );
}

function SortHeader({
  label,
  sortKey,
  sort,
  onSort,
  right,
}: {
  label: string;
  sortKey: SortKey;
  sort: { key: SortKey; desc: boolean };
  onSort: (key: SortKey) => void;
  right?: boolean;
}) {
  const active = sort.key === sortKey;
  return (
    <th
      aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}
      className={cn("h-9 whitespace-nowrap px-4 font-medium text-ds-muted shadow-[inset_0_-1px_0_var(--ds-rule)]", right && "text-right")}
    >
      <button type="button" onClick={() => onSort(sortKey)} className="cursor-pointer hover:text-ds-text">
        {label}
        {active && <span className="ml-1 text-[10px]">{sort.desc ? "↓" : "↑"}</span>}
      </button>
    </th>
  );
}

/** One bucket: what it stores (with Recalculate and Hold to clear), where it is, its actions. */
function BucketDetails({
  target,
  base,
  browsing,
  canManage,
  canMakeDefault,
  onClose,
  onBrowse,
  onEdit,
  onConfirm,
}: {
  target: Target | null;
  base: string;
  browsing: boolean;
  canManage: boolean;
  canMakeDefault: boolean;
  onClose: () => void;
  onBrowse: (t: Target) => void;
  onEdit: (b: BucketView) => void;
  onConfirm: (kind: "default" | "disconnect", b: BucketView) => void;
}) {
  const { fetch, readOnly } = useOpeninary();
  const queryClient = useQueryClient();
  // Shares the table's query: updates as soon as it does.
  const { data: storage } = useQuery({
    queryKey: statsKey(base),
    queryFn: async () => {
      const res = await fetch(`${base}/storage/stats`);
      if (!res.ok) throw new Error("Could not load the storage");
      return (await res.json()) as StatsBody;
    },
    enabled: !!target,
  });
  const post = async (path: string) => {
    const res = await fetch(`${base}/storage/${path}`, { method: "POST" });
    if (!res.ok) throw new Error("Request failed");
    return res.json() as Promise<StatsBody>;
  };
  const recalculate = useMutation({
    mutationFn: () => post("stats/recalculate"),
    onSuccess: (body) => queryClient.setQueryData(statsKey(base), body),
    onError: () => toast.error("Couldn't measure this bucket"),
  });
  const clear = useMutation({
    mutationFn: () => post("cache/clear"),
    onSuccess: async () => {
      const freed = storage ? formatFileSize(storage.cache.size) : "";
      await queryClient.invalidateQueries({ queryKey: statsKey(base) });
      toast.success(`Cache of ${target && nameOf(target)} cleared${freed && `, ${freed} freed`}`);
    },
    onError: () => toast.error("Couldn't clear the cache"),
  });

  const bucket = target === "disk" ? null : target;
  const manage = canManage && bucket?.source === "dashboard";
  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[520px] gap-0 p-0">
        {target && (
          <>
            <DialogHeader className="flex-row items-center gap-3 px-6 pt-6 pb-5 text-left">
              <ProviderMark id={providerOf(target)} large />
              <div className="min-w-0">
                <DialogTitle className="flex items-center gap-2 text-[18px]/7">
                  <span className="truncate">{nameOf(target)}</span>
                  <Pills target={target} browsing={browsing} />
                </DialogTitle>
                <DialogDescription className="truncate font-mono text-[12px]/5">{where(target)}</DialogDescription>
              </div>
            </DialogHeader>

            <div className="space-y-5 px-6 pb-6">
              <StorageMeter
                storage={storage ? toStorage(storage) : null}
                recalculating={recalculate.isPending}
                clearing={clear.isPending}
                onRecalculate={readOnly ? undefined : () => recalculate.mutate()}
                onClear={readOnly ? undefined : () => clear.mutate()}
              />

              <section className="space-y-2">
                <h3 className="font-medium text-[13px] text-ds-muted">Details</h3>
                <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-[13px]/5">
                  <dt className="text-ds-faint">Provider</dt>
                  <dd className="truncate text-ds-secondary">{providerLabel(providerOf(target))}</dd>
                  {bucket ? (
                    <>
                      <dt className="text-ds-faint">Region</dt>
                      <dd className="truncate font-mono text-[12px] text-ds-secondary">{regionOf(bucket)}</dd>
                      <dt className="text-ds-faint">Bucket</dt>
                      <dd className="truncate font-mono text-[12px] text-ds-secondary">{bucket.bucketName}</dd>
                      {bucket.prefix && (
                        <>
                          <dt className="text-ds-faint">Folder</dt>
                          <dd className="truncate font-mono text-[12px] text-ds-secondary">{bucket.prefix}</dd>
                        </>
                      )}
                      <dt className="text-ds-faint">Endpoint</dt>
                      <dd className="truncate font-mono text-[12px] text-ds-secondary">
                        {bucket.endpoint ?? "Default for the region"}
                      </dd>
                      {bucket.publicUrl && (
                        <>
                          <dt className="text-ds-faint">Public URL</dt>
                          <dd className="truncate font-mono text-[12px] text-ds-secondary">{bucket.publicUrl}</dd>
                        </>
                      )}
                      <dt className="text-ds-faint">Access key</dt>
                      <dd className="truncate font-mono text-[12px] text-ds-secondary">{bucket.accessKeyHint}</dd>
                      <dt className="text-ds-faint">Bucket ID</dt>
                      <dd className="min-w-0">
                        <CopyValue value={bucket.id} />
                      </dd>
                      {bucket.createdAt && (
                        <>
                          <dt className="text-ds-faint">Created</dt>
                          <dd className="text-ds-secondary">
                            {new Date(bucket.createdAt).toLocaleDateString("en-US", { dateStyle: "medium" })}
                          </dd>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <dt className="text-ds-faint">Folder</dt>
                      <dd className="text-ds-secondary">
                        The API's public/ folder. Lost with the server unless it sits on a backed-up volume.
                      </dd>
                    </>
                  )}
                </dl>
              </section>
            </div>

            {(manage || !browsing) && (
            <div className="flex flex-wrap items-center gap-2 border-ds-divider border-t px-6 py-4">
              {manage && bucket && (
                <Button
                  variant="ghost"
                  className="text-ds-red hover:text-ds-red"
                  onClick={() => onConfirm("disconnect", bucket)}
                >
                  Disconnect
                </Button>
              )}
              <div className="ml-auto flex flex-wrap gap-2">
                {manage && bucket && (
                  <Button variant="outline" onClick={() => onEdit(bucket)}>
                    Edit
                  </Button>
                )}
                {manage && bucket && !bucket.isDefault && canMakeDefault && (
                  <Button variant="outline" onClick={() => onConfirm("default", bucket)}>
                    Make default
                  </Button>
                )}
                {!browsing && (
                  <Button onClick={() => onBrowse(target)}>
                    Browse
                    <ArrowRight />
                  </Button>
                )}
              </div>
            </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ds-field shadow-[0_0_0_1px_var(--ds-rule)]">
      {children}
    </span>
  );
}

