"use client";

import { BucketDialog, type BucketChange, providerById } from "@openinary/dashboard";
import {
  Button,
  cn,
  DefaultDialog,
  DeleteConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
  invalidateStorage,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SettingsField,
  Spinner,
  Tabs,
  TabsList,
  TabsTab,
} from "@openinary/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  ListFilter,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import {
  colorClass,
  type Environment,
  EnvironmentDot,
  EnvironmentMenu,
  ManageEnvironmentsDialog,
  NewEnvironmentDialog,
  useEnvironments,
  useSetEnvironment,
} from "@/components/settings/bucket-environments";
import { UpgradeDialog } from "@/components/settings/upgrade-dialog";
import { useBucketSwitch } from "@/components/sidebar/bucket-switch-context";
import { useAccount } from "@/hooks/use-account";
import { trackPaywallClosed, trackPaywallViewed, trackPurchaseStarted } from "@/lib/analytics";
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
 * Managed buckets are prefixes of the one R2 bucket we run, so they all live
 * where it does: its location hint, set when it was created.
 */
const MANAGED_REGION = { name: "Western Europe", code: "WEUR" };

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

const providerOf = (bucket: CloudBucket) =>
  bucket.connection ? providerById(bucket.connection.provider).id : "openinary";
const providerLabel = (id: string) => (id === "openinary" ? "Openinary" : providerById(id).label);

function ProviderMark({ id, large }: { id: string; large?: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center bg-ds-field shadow-[0_0_0_1px_var(--ds-rule)]",
        large ? "size-9 rounded-[10px] [&_svg]:size-[18px]!" : "size-6 rounded-[7px] [&_svg]:size-3.5!",
      )}
    >
      {id === "openinary" ? <Logo markOnly className="size-4" /> : providerById(id).icon}
    </span>
  );
}

function region(bucket: CloudBucket): { name: string; code: string | null } {
  if (!bucket.connection) return MANAGED_REGION;
  const code = bucket.connection.region;
  if (!code || code === "auto") return { name: "Automatic", code: null };
  return { name: code, code: null };
}

/** Where the files are, under the name: the folder in their bucket, or ours. */
const subtitle = (bucket: CloudBucket) => {
  const c = bucket.connection;
  if (!c) return "Managed by Openinary";
  return c.prefix ? `${c.bucketName}/${c.prefix}` : (c.bucketName ?? "");
};

const ago = (iso: string) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 60) return rtf.format(-minutes, "minute");
  if (minutes < 1440) return rtf.format(-Math.round(minutes / 60), "hour");
  return rtf.format(-Math.round(minutes / 1440), "day");
};

type SortKey = "name" | "environment" | "provider" | "files" | "storage";
const SORTS: [SortKey, string][] = [
  ["name", "Name"],
  ["environment", "Environment"],
  ["provider", "Provider"],
  ["files", "Files"],
  ["storage", "Storage"],
];

export function BucketsTab() {
  const queryClient = useQueryClient();
  const buckets = useQuery(orpc.bucket.list.queryOptions());
  const quota = useQuery(orpc.bucket.quota.queryOptions());
  const environmentsQuery = useEnvironments();
  const environments = environmentsQuery.data ?? [];
  const { isSwitching, switchingToId, switchToBucket } = useBucketSwitch();
  const { assign } = useSetEnvironment();
  // Members can switch buckets but not create, rename, delete or file them.
  const account = useAccount();
  const canManage = account.can("bucket.manage");

  const [tab, setTab] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [envFilter, setEnvFilter] = useState<string[]>([]);
  const [providerFilter, setProviderFilter] = useState<string[]>([]);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "name", desc: false });

  const [dialog, setDialog] = useState<{ editing: CloudBucket | null } | null>(null);
  const [newEnvironment, setNewEnvironment] = useState("");
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<CloudBucket | null>(null);
  const [toDelete, setToDelete] = useState<CloudBucket | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [managing, setManaging] = useState(false);
  const [creatingEnvironment, setCreatingEnvironment] = useState(false);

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
  const createEnvironment = useMutation(
    orpc.bucket.createEnvironment.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({ queryKey: orpc.bucket.environments.key() }),
    }),
  );

  const all = buckets.data ?? [];
  const loading = buckets.isLoading || quota.isLoading || environmentsQuery.isLoading;
  // Read after mount: localStorage doesn't exist on the server.
  const [skeletonRows, setSkeletonRows] = useState(2);
  useEffect(() => setSkeletonRows(rememberedRows()), []);
  useEffect(() => {
    if (buckets.data) {
      try {
        localStorage.setItem(ROWS_KEY, String(buckets.data.length));
      } catch {}
    }
  }, [buckets.data]);
  const isOnlyBucket = all.length === 1;
  const atLimit = !!quota.data && quota.data.used >= quota.data.limit;
  // No quota yet (loading, or it failed) means no create: an enabled button
  // would open a form the server is about to refuse.
  const canCreate = !!quota.data && !atLimit;
  // At the limit on Free, Add bucket opens the upgrade dialog instead: the
  // billing page shows it only on a plan below Pay as you go (`external` is
  // its marker here) and to whoever can pay.
  const canUpgrade =
    atLimit && !quota.data?.external && account.can("billing");
  const [upgrading, setUpgrading] = useState(false);
  const checkout = useMutation(orpc.billing.checkout.mutationOptions());
  // Same dialog, checkout and events as the billing page's, opened here.
  const paywall = { source: "buckets", focus: null, variant: "b" as const };
  const upgrade = () => {
    setUpgrading(true);
    trackPaywallViewed(paywall);
  };
  const startCheckout = async () => {
    trackPurchaseStarted(paywall);
    try {
      const { paymentUrl } = await checkout.mutateAsync({});
      if (paymentUrl) window.location.href = paymentUrl;
    } catch {
      toast.error("Couldn't open the payment page");
    }
  };

  const environmentOf = (bucket: CloudBucket) =>
    environments.find((e) => e.id === bucket.environmentId);
  const countIn = (id: string | null) =>
    all.filter((b) => (environmentOf(b)?.id ?? null) === id).length;
  // A tab whose environment was deleted, or emptied, falls back to All.
  const activeTab =
    tab === "all" || (tab === "none" ? countIn(null) > 0 : environments.some((e) => e.id === tab))
      ? tab
      : "all";

  const needle = query.trim().toLowerCase();
  const rows = all
    .filter((b) => {
      const env = environmentOf(b)?.id ?? "none";
      if (activeTab !== "all" && env !== activeTab) return false;
      if (envFilter.length && !envFilter.includes(env)) return false;
      if (providerFilter.length && !providerFilter.includes(providerOf(b))) return false;
      if (!needle) return true;
      return [b.name, subtitle(b), providerLabel(providerOf(b)), region(b).name, environmentOf(b)?.name]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    })
    .sort((a, b) => {
      const value = (x: CloudBucket): string | number =>
        sort.key === "files"
          ? x.storageFileCount
          : sort.key === "storage"
            ? x.storageBytes
            : sort.key === "environment"
              ? (environmentOf(x)?.name ?? "￿")
              : sort.key === "provider"
                ? providerLabel(providerOf(x))
                : x.name;
      const [x, y] = [value(a), value(b)];
      const order = typeof x === "number" ? x - (y as number) : x.localeCompare(y as string);
      return sort.desc ? -order : order;
    });
  const filtered = activeTab !== "all" || envFilter.length + providerFilter.length > 0 || needle;
  const usedProviders = [...new Set(all.map(providerOf))];
  const details = all.find((b) => b.id === detailsId) ?? null;

  const sortBy = (key: SortKey) =>
    setSort((s) =>
      s.key === key ? { key, desc: !s.desc } : { key, desc: key === "files" || key === "storage" },
    );
  const clearFilters = () => {
    setTab("all");
    setQuery("");
    setEnvFilter([]);
    setProviderFilter([]);
  };
  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const openAdd = () => {
    // Adding from an environment's tab files the bucket there.
    setNewEnvironment(activeTab !== "all" && activeTab !== "none" ? activeTab : "");
    setDialog({ editing: null });
  };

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
    if (newEnvironment) await assign(created.id, newEnvironment);
    await switchToBucket(created.id);
    await refresh();
    toast.success(`Switched to “${created.name}”`);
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
        invalidateStorage(queryClient),
      ]);
      toast.success(
        toDelete.connection ? `Disconnected “${toDelete.name}”` : `Deleted “${toDelete.name}”`,
      );
      if (detailsId === toDelete.id) setDetailsId(null);
      setToDelete(null);
      setConfirmName("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't delete bucket");
    } finally {
      setIsDeleting(false);
    }
  };

  const actionsMenu = (bucket: CloudBucket) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-ds-muted"
          aria-label={`${bucket.name} actions`}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        {!bucket.active && (
          <DropdownMenuItem disabled={isSwitching} onSelect={() => switchToBucket(bucket.id)}>
            Switch to this bucket
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => setDetailsId(bucket.id)}>View details</DropdownMenuItem>
        {canManage && (
          <>
            <DropdownMenuItem onSelect={() => setRenaming(bucket)}>Rename</DropdownMenuItem>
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
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const environmentButton = (bucket: CloudBucket, boxed?: boolean) => {
    const env = environmentOf(bucket);
    return (
      <EnvironmentMenu
        bucketId={bucket.id}
        environmentId={env?.id ?? null}
        environments={environments}
        canManage={canManage}
      >
        <button
          type="button"
          disabled={!canManage}
          className={cn(
            "inline-flex items-center gap-2 whitespace-nowrap rounded-[7px] text-[13px]/5 enabled:cursor-pointer enabled:hover:bg-ds-hover",
            boxed ? "h-8 px-2.5 shadow-[0_0_0_1px_var(--ds-border-strong)]" : "-ml-2 h-7 px-2",
            env ? "text-ds-secondary" : "text-ds-faint",
          )}
        >
          {env ? <EnvironmentDot color={env.color} /> : null}
          {env?.name ?? (canManage ? "Set environment" : "None")}
          {boxed && canManage && <ChevronDown className="size-3.5 text-ds-faint" />}
        </button>
      </EnvironmentMenu>
    );
  };

  return (
    <div className="space-y-4">
      {/* One skeleton for the whole page, revealed once everything it shows
          has loaded, so nothing moves after: under this id skullet recalls
          the page as it last looked. */}
      <Skeleton id="buckets-page" loading={loading} label="Loading buckets">
      <div className="space-y-4">
      <Overview buckets={all} environments={environments} quota={quota.data} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="max-w-full overflow-x-auto [scrollbar-width:none]">
          {/* The same sliding tabs as Usage & billing. */}
          <Tabs value={activeTab} onValueChange={(value) => setTab(value as string)}>
            <TabsList aria-label="Environment">
              <TabsTab value="all">
                All buckets <TabCount n={all.length} />
              </TabsTab>
              {environments
                .filter((e) => countIn(e.id) > 0)
                .map((e) => (
                  <TabsTab key={e.id} value={e.id}>
                    <EnvironmentDot color={e.color} />
                    {e.name} <TabCount n={countIn(e.id)} />
                  </TabsTab>
                ))}
              {environments.length > 0 && countIn(null) > 0 && (
                <TabsTab value="none">
                  No environment <TabCount n={countIn(null)} />
                </TabsTab>
              )}
            </TabsList>
          </Tabs>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {canManage && (
            <Button variant="ghost" size="sm" onClick={() => setManaging(true)}>
              <Settings2 />
              Environments
            </Button>
          )}
          {canManage && (
            <Button
              size="sm"
              disabled={!canCreate && !canUpgrade}
              onClick={canCreate ? openAdd : upgrade}
            >
              <Plus />
              Add bucket
            </Button>
          )}
        </div>
      </div>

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
              {envFilter.length + providerFilter.length > 0 && (
                <span className="rounded-[5px] bg-ds-active px-1.5 text-[11px]/4 text-ds-text tabular-nums">
                  {envFilter.length + providerFilter.length}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-52">
            {environments.length > 0 && (
              <>
                <DropdownMenuLabel>Environment</DropdownMenuLabel>
                {[...environments, { id: "none", name: "No environment", color: "" }].map((e) => (
                  <DropdownMenuCheckboxItem
                    key={e.id}
                    checked={envFilter.includes(e.id)}
                    onSelect={(ev) => ev.preventDefault()}
                    onCheckedChange={() => setEnvFilter((f) => toggle(f, e.id))}
                  >
                    <EnvironmentDot color={e.color || undefined} />
                    {e.name}
                  </DropdownMenuCheckboxItem>
                ))}
                <DropdownMenuSeparator />
              </>
            )}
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
        {envFilter.map((id) => {
          const env = environments.find((e) => e.id === id);
          return (
            <FilterChip key={id} onRemove={() => setEnvFilter((f) => f.filter((x) => x !== id))}>
              <EnvironmentDot color={env?.color} />
              {env?.name ?? "No environment"}
            </FilterChip>
          );
        })}
        {providerFilter.map((id) => (
          <FilterChip key={id} onRemove={() => setProviderFilter((f) => f.filter((x) => x !== id))}>
            {providerLabel(id)}
          </FilterChip>
        ))}
        <span className="ml-auto text-[13px] text-ds-faint tabular-nums">
          {filtered ? `${rows.length} of ${all.length}` : all.length}{" "}
          {all.length === 1 ? "bucket" : "buckets"}
        </span>
      </div>

        {buckets.isError ? (
          <p className="text-destructive text-sm">Failed to load buckets.</p>
        ) : (
          <div className="ds-tile">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]/5">
                <thead className="text-left">
                  <tr>
                    <SortHeader label="Bucket" sortKey="name" sort={sort} onSort={sortBy} />
                    <SortHeader label="Environment" sortKey="environment" sort={sort} onSort={sortBy} />
                    <SortHeader label="Provider" sortKey="provider" sort={sort} onSort={sortBy} />
                    <th className="h-9 px-4 font-medium text-ds-muted shadow-[inset_0_-1px_0_var(--ds-rule)]">Region</th>
                    <SortHeader label="Files" sortKey="files" sort={sort} onSort={sortBy} right />
                    <SortHeader label="Storage" sortKey="storage" sort={sort} onSort={sortBy} right />
                    <th className="w-12 shadow-[inset_0_-1px_0_var(--ds-rule)]" />
                  </tr>
                </thead>
                <tbody>
                  {(loading ? placeholderRows(skeletonRows) : rows).map((bucket) => {
                    const where = region(bucket);
                    const measured = bucket.statsUpdatedAt !== null;
                    return (
                      <tr
                        key={bucket.id}
                        onClick={() => setDetailsId(bucket.id)}
                        className="cursor-pointer shadow-[inset_0_-1px_0_var(--ds-rule)] last:shadow-none hover:bg-ds-row-hover"
                      >
                        <td className="max-w-64 px-4 py-2.5">
                          <button
                            type="button"
                            className="block max-w-full cursor-pointer text-left"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailsId(bucket.id);
                            }}
                          >
                            <span className="flex items-center gap-1.5 font-medium">
                              <span className="truncate">{bucket.name}</span>
                              {bucket.active && <span className="ds-pill ds-pill-green">Active</span>}
                              {switchingToId === bucket.id && <Spinner className="size-3" />}
                            </span>
                            <span className="block truncate font-mono text-[12px]/5 text-ds-faint">
                              {subtitle(bucket)}
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-2.5">{environmentButton(bucket)}</td>
                        <td className="px-4 py-2.5">
                          <span className="flex items-center gap-2 whitespace-nowrap text-ds-secondary">
                            <ProviderMark id={providerOf(bucket)} />
                            {providerLabel(providerOf(bucket))}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <span className="block text-ds-secondary">{where.name}</span>
                          {where.code && (
                            <span className="block font-mono text-[12px]/5 text-ds-faint">{where.code}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {measured ? bucket.storageFileCount.toLocaleString("en-US") : <NotMeasured />}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-right text-ds-muted tabular-nums">
                          {measured ? formatFileSize(bucket.storageBytes) : <NotMeasured />}
                        </td>
                        <td className="pr-2 text-right">{actionsMenu(bucket)}</td>
                      </tr>
                    );
                  })}
                  {!loading && rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-ds-muted">
                        No bucket matches these filters.{" "}
                        <button
                          type="button"
                          className="cursor-pointer font-medium text-ds-text underline-offset-2 hover:underline"
                          onClick={clearFilters}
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
        )}
      </div>
      </Skeleton>

      {atLimit && (
        <p className="text-[13px]/5 text-ds-muted">
          You've used all {quota.data?.limit} buckets on your plan.{" "}
          <button
            type="button"
            className="cursor-pointer underline underline-offset-2 hover:text-ds-text"
            onClick={upgrade}
          >
            Upgrade for more
          </button>
          .
        </p>
      )}

      <BucketDetails
        bucket={details}
        environmentButton={details && environmentButton(details, true)}
        canManage={canManage}
        isOnlyBucket={isOnlyBucket}
        switching={isSwitching}
        onClose={() => setDetailsId(null)}
        onSwitch={(b) => switchToBucket(b.id)}
        onRename={setRenaming}
        onEditConnection={(b) => setDialog({ editing: b })}
        onDelete={setToDelete}
      />

      <BucketDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        bucket={dialog?.editing ? asView(dialog.editing) : null}
        managed={{
          externalAllowed: !!quota.data?.external,
          region: `${MANAGED_REGION.name} (${MANAGED_REGION.code})`,
          onUpgrade: () => {
            setDialog(null);
            upgrade();
          },
        }}
        extra={
          !dialog?.editing && (
            <SettingsField label="Environment">
              <Select
                value={newEnvironment || "none"}
                onValueChange={(value) => {
                  if (value === "new") return setCreatingEnvironment(true);
                  setNewEnvironment(value === "none" ? "" : (value as string));
                }}
              >
                <SelectTrigger className="w-full">
                  <span className="flex items-center gap-2">
                    <EnvironmentDot color={environments.find((e) => e.id === newEnvironment)?.color} />
                    {environments.find((e) => e.id === newEnvironment)?.name ?? "None"}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {environments.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      <EnvironmentDot color={e.color} />
                      {e.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="new">New environment…</SelectItem>
                </SelectContent>
              </Select>
            </SettingsField>
          )
        }
        onSave={save}
      />

      <NewEnvironmentDialog
        open={creatingEnvironment}
        onOpenChange={setCreatingEnvironment}
        onCreate={async (input) => {
          try {
            const created = await createEnvironment.mutateAsync(input);
            setNewEnvironment(created.id);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Couldn't create the environment");
          }
        }}
      />

      <UpgradeDialog
        open={upgrading}
        onOpenChange={(open) => {
          if (open) return;
          trackPaywallClosed(paywall);
          setUpgrading(false);
        }}
        title={
          quota.data?.limit === 1
            ? "You've used your Free bucket"
            : `You've used your ${quota.data?.limit ?? ""} Free buckets`
        }
        hero={null}
        note={null}
        pending={checkout.isPending}
        onContinue={() => void startCheckout()}
      />

      <ManageEnvironmentsDialog
        open={managing}
        onOpenChange={setManaging}
        environments={environments}
        countOf={(id) => countIn(id)}
      />

      <RenameDialog bucket={renaming} onClose={() => setRenaming(null)} onRename={(bucketId, name) => rename.mutateAsync({ bucketId, name })} />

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
            <DialogFooter className="-mx-4 -mb-4 rounded-b-lg border-t bg-muted/50 px-4 py-4">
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
            </DialogFooter>
          </div>
        </DefaultDialog>
      )}
    </div>
  );
}

/**
 * Rows without data for the skeleton to trace, as many as the table had last
 * time (remembered in localStorage), so it doesn't grow or shrink on reveal.
 */
const ROWS_KEY = "openinary:buckets-rows";
const rememberedRows = () => {
  try {
    return Math.min(20, Math.max(1, Number(localStorage.getItem(ROWS_KEY)) || 2));
  } catch {
    return 2;
  }
};
const placeholderRows = (count: number) => Array.from({ length: count }, (_, i) => i).map(
  (i) =>
    ({
      id: `placeholder-${i}`,
      name: "My bucket",
      active: i === 0, // one bucket is always active, with its pill
      createdAt: "",
      storageBytes: 0,
      storageFileCount: 0,
      cacheBytes: 0,
      cacheFileCount: 0,
      statsUpdatedAt: "",
      environmentId: null,
      storage: "managed",
      connection: null,
    }) satisfies CloudBucket,
);

/** Stats are a snapshot taken from the bucket's details, absent until measured once. */
function NotMeasured() {
  return (
    <span className="text-ds-faint" title="Not measured yet. Open the bucket to measure it.">
      —
    </span>
  );
}

const TabCount = ({ n }: { n: number }) => <span className="text-ds-faint tabular-nums">{n}</span>;

function FilterChip({ onRemove, children }: { onRemove: () => void; children: React.ReactNode }) {
  return (
    <span className="ds-pill gap-1.5 pr-1">
      {children}
      <button
        type="button"
        aria-label="Remove filter"
        onClick={onRemove}
        className="flex size-4 cursor-pointer items-center justify-center rounded-full text-ds-faint hover:text-ds-text"
      >
        <X className="size-3" />
      </button>
    </span>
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

function Overview({
  buckets,
  environments,
  quota,
}: {
  buckets: CloudBucket[];
  environments: Environment[];
  quota?: { used: number; limit: number };
}) {
  const files = buckets.reduce((sum, b) => sum + b.storageFileCount, 0);
  const bytes = buckets.reduce((sum, b) => sum + b.storageBytes, 0);
  const providers = [...new Set(buckets.map(providerOf))];
  // Storage per environment, in the order of the tabs, unfiled last.
  const envOf = (b: CloudBucket) =>
    environments.some((e) => e.id === b.environmentId) ? b.environmentId : null;
  const shares = [...environments, { id: null, name: "No environment", color: "grey" }]
    .map((e) => ({
      ...e,
      bytes: buckets
        .filter((b) => envOf(b) === e.id)
        .reduce((sum, b) => sum + b.storageBytes, 0),
    }))
    .filter((e) => e.bytes > 0);
  const used = quota?.used ?? buckets.length;
  const limit = quota?.limit;

  return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Buckets">
          {used}
          <span className="ml-1 text-ds-faint text-sm">of {limit ?? 1}</span>
          {/* Always drawn, so the row of tiles keeps its height while loading. */}
          <span className="mt-2.5 block h-1 overflow-clip rounded-full bg-ds-active">
            <span
              className="block h-full rounded-full bg-ds-secondary"
              style={{ width: `${limit ? Math.min(100, (used / limit) * 100) : 0}%` }}
            />
          </span>
        </Tile>
        <Tile label="Files">{files.toLocaleString("en-US")}</Tile>
        <Tile label="Storage">
          {formatFileSize(bytes)}
          {bytes > 0 && shares.length > 1 && (
            <span
              className="mt-2.5 flex h-1 gap-0.5 overflow-clip rounded-full"
              title={shares.map((s) => `${s.name}: ${formatFileSize(s.bytes)}`).join("\n")}
            >
              {shares.map((share) => (
                <span
                  key={share.id ?? "none"}
                  className={cn("h-full", colorClass(share.color))}
                  style={{ width: `${(share.bytes / bytes) * 100}%` }}
                />
              ))}
            </span>
          )}
        </Tile>
        <Tile label="Providers">
          <span className="flex items-center gap-2.5">
            {providers.length}
            <span className="flex -space-x-1.5">
              {providers.map((id) => (
                <span key={id} className="rounded-[8px] bg-ds-card p-px" title={providerLabel(id)}>
                  <ProviderMark id={id} />
                </span>
              ))}
            </span>
          </span>
        </Tile>
      </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="ds-tile px-3 py-2.5">
      <p className="font-medium text-[13px]">{label}</p>
      <div className="mt-0.5 text-2xl tabular-nums">{children}</div>
    </div>
  );
}

function BucketDetails({
  bucket,
  environmentButton,
  canManage,
  isOnlyBucket,
  switching,
  onClose,
  onSwitch,
  onRename,
  onEditConnection,
  onDelete,
}: {
  bucket: CloudBucket | null;
  environmentButton: React.ReactNode;
  canManage: boolean;
  isOnlyBucket: boolean;
  switching: boolean;
  onClose: () => void;
  onSwitch: (bucket: CloudBucket) => void;
  onRename: (bucket: CloudBucket) => void;
  onEditConnection: (bucket: CloudBucket) => void;
  onDelete: (bucket: CloudBucket) => void;
}) {
  const c = bucket?.connection;
  const where = bucket && region(bucket);
  return (
    <Dialog open={!!bucket} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[520px] gap-0 p-0">
        {bucket && where && (
          <>
            <DialogHeader className="flex-row items-center gap-3 px-6 pt-6 pb-5 text-left">
              <ProviderMark id={providerOf(bucket)} large />
              <div className="min-w-0">
                <DialogTitle className="flex items-center gap-2 text-[18px]/7">
                  <span className="truncate">{bucket.name}</span>
                  {bucket.active && <span className="ds-pill ds-pill-green">Active</span>}
                </DialogTitle>
                <DialogDescription className="truncate font-mono text-[12px]/5">
                  {subtitle(bucket)}
                </DialogDescription>
              </div>
            </DialogHeader>

            <div className="space-y-5 px-6 pb-6">
              <StorageMeter bucket={bucket} />

              <section className="space-y-2">
                <h3 className="font-medium text-[13px] text-ds-muted">Environment</h3>
                {environmentButton}
              </section>

              <section className="space-y-2">
                <h3 className="font-medium text-[13px] text-ds-muted">Details</h3>
                <dl className="grid grid-cols-[7rem_1fr] gap-y-2 text-[13px]/5">
                  <dt className="text-ds-faint">Provider</dt>
                  <dd className="truncate text-ds-secondary">{providerLabel(providerOf(bucket))}</dd>
                  <dt className="text-ds-faint">Region</dt>
                  <dd className="truncate text-ds-secondary">
                    {where.name}
                    {where.code && <span className="ml-1.5 font-mono text-[12px] text-ds-faint">{where.code}</span>}
                  </dd>
                  {c && (
                    <>
                      <dt className="text-ds-faint">Bucket</dt>
                      <dd className="truncate font-mono text-[12px] text-ds-secondary">{c.bucketName}</dd>
                      {c.prefix && (
                        <>
                          <dt className="text-ds-faint">Folder</dt>
                          <dd className="truncate font-mono text-[12px] text-ds-secondary">{c.prefix}</dd>
                        </>
                      )}
                      <dt className="text-ds-faint">Endpoint</dt>
                      <dd className="truncate font-mono text-[12px] text-ds-secondary">{c.endpoint ?? "Default for the region"}</dd>
                      <dt className="text-ds-faint">Access key</dt>
                      <dd className="truncate font-mono text-[12px] text-ds-secondary">{c.accessKeyHint}</dd>
                    </>
                  )}
                  <dt className="text-ds-faint">Bucket ID</dt>
                  <dd className="min-w-0">
                    <CopyValue value={bucket.id} />
                  </dd>
                  <dt className="text-ds-faint">Created</dt>
                  <dd className="text-ds-secondary">
                    {new Date(bucket.createdAt).toLocaleDateString("en-US", { dateStyle: "medium" })}
                  </dd>
                </dl>
              </section>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-ds-divider border-t px-6 py-4">
              {canManage && (
                <Button
                  variant="ghost"
                  className="text-ds-red hover:text-ds-red"
                  disabled={isOnlyBucket}
                  onClick={() => onDelete(bucket)}
                >
                  {c ? "Disconnect" : "Delete"}
                </Button>
              )}
              <div className="ml-auto flex flex-wrap gap-2">
                {canManage && (
                  <Button variant="outline" onClick={() => onRename(bucket)}>
                    Rename
                  </Button>
                )}
                {canManage && c && (
                  <Button variant="outline" onClick={() => onEditConnection(bucket)}>
                    Edit connection
                  </Button>
                )}
                {!bucket.active && (
                  <Button disabled={switching} onClick={() => onSwitch(bucket)}>
                    Switch to it
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Lucide's Copy is too heavy beside 12px mono text: a smaller front square
 * and only the visible corner of the back one, at a hairline stroke.
 */
function CopyGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true" className={className}>
      <rect x="4.5" y="4.5" width="6" height="6" rx="1.25" />
      <path d="M7.5 2.75V2.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h.25" strokeLinecap="round" />
    </svg>
  );
}

/** A value with a copy button that shows on hover (or keyboard focus). */
function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  // The whole value is the button; the icon only shows on hover or focus.
  return (
    <button
      type="button"
      title={copied ? "Copied" : "Copy"}
      aria-label={`Copy ${value}`}
      className="group flex max-w-full cursor-pointer items-center gap-1.5 font-mono text-[12px] text-ds-secondary"
      onClick={() =>
        navigator.clipboard.writeText(value).then(
          () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          },
          () => toast.error("Couldn't copy"),
        )
      }
    >
      <span className="truncate">{value}</span>
      {copied ? (
        <Check className="size-[11px] shrink-0" strokeWidth={1.5} />
      ) : (
        <CopyGlyph className="size-[11px] shrink-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" />
      )}
    </button>
  );
}

// Not oRPC procedures, like DELETE: they need the Worker's real R2 binding.
async function bucketRequest(bucketId: string, action: "stats/recalculate" | "cache/clear") {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_SERVER_URL}/buckets/${bucketId}/${action}`,
    { method: "POST", credentials: "include" },
  );
  if (!response.ok) throw new Error("Request failed");
}

/** How long "Hold to clear" must be held. */
const HOLD_MS = 1100;

/**
 * What the bucket stores, files and cached transformations, with the cache's
 * one action. This is what the old Storage settings page showed, for the
 * active bucket only.
 */
function StorageMeter({ bucket }: { bucket: CloudBucket }) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: orpc.bucket.list.key() }),
      // The file browser's own stats (@openinary/ui), when this is the active bucket.
      queryClient.invalidateQueries({ queryKey: ["openinary", "storage-stats"] }),
    ]);
  const recalculate = useMutation({
    mutationFn: () => bucketRequest(bucket.id, "stats/recalculate"),
    onSuccess: refresh,
    onError: () => toast.error("Couldn't measure this bucket"),
  });
  const clear = useMutation({
    mutationFn: () => bucketRequest(bucket.id, "cache/clear"),
    onSuccess: async () => {
      await refresh();
      toast.success(`Cache of ${bucket.name} cleared, ${formatFileSize(bucket.cacheBytes)} freed`);
    },
    onError: () => toast.error("Couldn't clear the cache"),
  });

  const measured = !!bucket.statsUpdatedAt;
  const total = bucket.storageBytes + bucket.cacheBytes;
  return (
    <section className="ds-tile p-4">
      <div className="mb-3 flex items-baseline gap-2">
        <span className="font-semibold text-[22px]/7 tabular-nums tracking-tight">
          {measured ? formatFileSize(total) : "—"}
        </span>
        <span className="text-[13px] text-ds-faint">{measured ? "stored" : "Not measured yet"}</span>
        <span className="ml-auto flex items-center gap-1 text-[12px] text-ds-faint">
          {recalculate.isPending ? "Measuring" : bucket.statsUpdatedAt && ago(bucket.statsUpdatedAt)}
          <Button
            variant="ghost"
            size="icon"
            className="size-6"
            aria-label="Recalculate"
            title="Recalculate"
            disabled={recalculate.isPending}
            onClick={() => recalculate.mutate()}
          >
            <RefreshCw className={cn("size-3.5", recalculate.isPending && "animate-spin")} />
          </Button>
        </span>
      </div>

      <div
        role="img"
        aria-label={`${formatFileSize(bucket.storageBytes)} of files, ${formatFileSize(bucket.cacheBytes)} of cache`}
        className="flex h-2 overflow-hidden rounded-full bg-ds-subtle"
      >
        {total > 0 && (
          <>
            <i
              className="h-full bg-ds-blue transition-[flex-grow] duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
              style={{ flexGrow: bucket.storageBytes / total, flexBasis: 0 }}
            />
            <i
              className={cn(
                "h-full bg-violet-400 transition-[flex-grow] duration-[450ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
                bucket.cacheBytes > 0 && "ml-0.5",
              )}
              style={{ flexGrow: bucket.cacheBytes / total, flexBasis: 0 }}
            />
          </>
        )}
      </div>

      <div className="mt-3.5 grid grid-cols-2">
        <div className="pr-3">
          <Legend color="bg-ds-blue" label="Files" />
          <p className="mt-0.5 font-medium text-[15px]/6 tabular-nums">
            {measured ? formatFileSize(bucket.storageBytes) : "—"}
          </p>
          <p className="text-[12px] text-ds-faint tabular-nums">
            {measured && plural(bucket.storageFileCount, "file")}
          </p>
        </div>
        <div className="border-ds-divider border-l pl-3.5">
          <Legend color="bg-violet-400" label="Cache" />
          <p className="mt-0.5 font-medium text-[15px]/6 tabular-nums">
            {measured ? formatFileSize(bucket.cacheBytes) : "—"}
          </p>
          <p className="text-[12px] text-ds-faint tabular-nums">
            {measured && plural(bucket.cacheFileCount, "cached file")}
          </p>
          <HoldButton
            disabled={bucket.cacheFileCount === 0 || clear.isPending}
            onHeld={() => clear.mutate()}
          >
            {clear.isPending ? "Clearing..." : bucket.cacheFileCount === 0 ? "Nothing cached" : "Hold to clear"}
          </HoldButton>
        </div>
      </div>
    </section>
  );
}

const plural = (count: number, noun: string) =>
  `${count.toLocaleString("en-US")} ${noun}${count === 1 ? "" : "s"}`;

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <p className="flex items-center gap-1.5 text-[12px] text-ds-muted">
      <span className={cn("size-2 rounded-[2px]", color)} />
      {label}
    </p>
  );
}

/**
 * Clears only after being held for HOLD_MS, by pointer or by Space/Enter, so
 * one stray click never empties a cache. Letting go early cancels.
 */
function HoldButton({
  disabled,
  onHeld,
  children,
}: {
  disabled: boolean;
  onHeld: () => void;
  children: React.ReactNode;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setHolding(false);
      onHeld();
    }, HOLD_MS);
  };
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
  };
  useEffect(() => stop, []);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled}
      className={cn(
        "relative mt-2.5 w-full touch-none select-none overflow-hidden transition-transform duration-150",
        holding && "scale-[0.98]",
      )}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={stop}
      onBlur={stop}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 origin-left bg-violet-400/20",
          holding
            ? "scale-x-100 transition-transform ease-linear"
            : "scale-x-0 transition-transform duration-200 ease-out",
        )}
        style={holding ? { transitionDuration: `${HOLD_MS}ms` } : undefined}
      />
      <span className="relative">{children}</span>
    </Button>
  );
}

function RenameDialog({
  bucket,
  onClose,
  onRename,
}: {
  bucket: CloudBucket | null;
  onClose: () => void;
  onRename: (bucketId: string, name: string) => Promise<unknown>;
}) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  // Starts from the bucket's name each time one is opened.
  if (bucket && bucket.id !== lastId) {
    setLastId(bucket.id);
    setName(bucket.name);
  }
  const close = () => {
    setLastId(null);
    onClose();
  };
  const submit = async () => {
    if (!bucket || !name.trim() || name.trim() === bucket.name) return close();
    setSaving(true);
    try {
      await onRename(bucket.id, name.trim());
      toast.success("Bucket renamed");
      close();
    } catch {
      toast.error("Couldn't rename bucket");
    } finally {
      setSaving(false);
    }
  };
  return (
    <DefaultDialog title="Rename bucket" isOpen={!!bucket} onClose={close} contentClassName="max-w-[384px]">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="text-[13px]/5 text-ds-muted">
          Only its name in Openinary changes. Its URLs and files stay the same.
        </p>
        <Input autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-label="Bucket name" />
        <DialogFooter className="-mx-4 -mb-4 rounded-b-lg border-t bg-muted/50 px-4 py-4">
          <Button type="button" variant="outline" size="sm" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" size="sm" className="min-w-[70px]" disabled={saving || !name.trim()}>
            {saving ? <Spinner size={16} /> : "Save"}
          </Button>
        </DialogFooter>
      </form>
    </DefaultDialog>
  );
}
