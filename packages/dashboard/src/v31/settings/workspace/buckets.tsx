"use client";

/**
 * Settings > Buckets (prototype buckets(), bkdetailModal(), bucketModal(),
 * the bucket row menu): the same screen on Cloud and self-hosted. Each app
 * maps its buckets to WsBucket and hands over what it can do (BucketOps).
 */
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { CloudIcon, PROVIDERS, providerById, type ProviderId } from "../../../components/buckets/providers";
import type { BucketConnection, BucketView } from "../../../components/buckets/use-buckets";
import { Menu, MenuItem, MenuLabel, MenuSep, Modal } from "../../overlays";
import { Badge, Btn, CopyIcon, cx, I, Meter, More, Sk, useSlide } from "../../primitives";
import { SettingsPage } from "../account/frame";
import { EnvDot, EnvField, EnvMenu, type EnvOps, EnvTag, type WsEnv } from "./envs";
import { Table } from "./table";
import { ago, copyText, fmtBytes, fmtCount, longDate } from "./util";

export type WsStats = { bytes: number; files: number; cacheBytes: number; cacheFiles: number; at: string | null };

export type WsBucket = {
  id: string;
  name: string;
  /** A ProviderId, or "openinary" (managed on Cloud), "disk" (this server), "env" (STORAGE_*). */
  provider: string;
  /** The bucket and folder at the provider, in mono under the name. */
  where?: string | null;
  isDefault: boolean;
  /** Managed by Openinary: deleted, not disconnected. */
  managed?: boolean;
  /** The saved connection, for "Edit keys…". */
  connection?: BucketView | null;
  envId: string | null;
  /** Undefined while loading, null when it failed. */
  stats: WsStats | null | undefined;
  /** "check": the keys stopped working. */
  status?: "ok" | "check";
  /** A storage cap (Cloud Free): shown as a meter. */
  limitBytes?: number;
  region?: string | null;
  /** "Connection" (or "Storage" for a managed bucket) rows of the details. */
  details: [string, React.ReactNode][];
  /** The line under the title in the details. */
  desc?: React.ReactNode;
  createdAt?: string | null;
  canRename?: boolean;
  canRemove?: boolean;
  canDefault?: boolean;
  canEnv?: boolean;
  canEditKeys?: boolean;
};

/** What saving the add/connect form sends. */
export type WsBucketChange = BucketConnection | { name: string } | { managed: true; name: string };

export type BucketOps = {
  open: (b: WsBucket) => void;
  setDefault?: (b: WsBucket) => Promise<unknown>;
  rename: (b: WsBucket, name: string) => Promise<unknown>;
  remove: (b: WsBucket) => Promise<unknown>;
  measure: (b: WsBucket) => Promise<unknown>;
  clearCache: (b: WsBucket) => Promise<unknown>;
  setEnv: (b: WsBucket, envId: string | null) => Promise<unknown>;
  /** Connect, create (managed) or edit. Returns the bucket's id and name. */
  save: (change: WsBucketChange, editing: WsBucket | null, envId: string | null) => Promise<{ id: string; name: string }>;
  env: EnvOps;
};

export type AddOptions = {
  /** Cloud: buckets can be managed by Openinary. */
  managed?: { externalAllowed: boolean; region?: string };
  /** False at the plan's limit: the button opens onUpgrade instead. */
  canAdd: boolean;
  onUpgrade?: () => void;
};

// Drawn under the skeletons while the list loads, never shown.
const SAMPLE_BUCKETS: WsBucket[] = [1].map((i) => ({
  id: `sample-${i}`,
  name: "sample-bucket",
  provider: "disk",
  isDefault: true,
  envId: null,
  stats: { bytes: 1.2e9, files: 1234, cacheBytes: 0, cacheFiles: 0, at: null },
  status: "ok",
  details: [],
}));

const errorOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const quietly = async (fn: () => Promise<unknown>, fail: string, ok?: string) => {
  try {
    await fn();
    if (ok) toast.success(ok);
  } catch (e) {
    toast.error(errorOf(e, fail));
  }
};

/** A provider's brand mark in the prototype's .plogo tile. */
export function ProviderLogo({ id, size = 18, mark }: { id: string; size?: number; mark?: React.ReactNode }) {
  if (id === "openinary")
    return (
      <span className="plogo ws-oi" style={{ width: size, height: size }}>
        {mark}
      </span>
    );
  return (
    <span className="plogo" style={{ width: size, height: size, color: "var(--ink3)" }}>
      {id === "disk" ? <I n="hard" s="xs" /> : id === "env" ? <CloudIcon /> : providerById(id).icon}
    </span>
  );
}

export const providerName = (id: string) =>
  id === "openinary" ? "Managed by Openinary" : id === "disk" ? "This server's disk" : id === "env" ? "S3 (environment)" : providerById(id).label;

function StatusBadge({ b }: { b: WsBucket }) {
  if (b.stats === undefined) return <Sk w={78} h={12} />;
  return b.status === "check" ? (
    <Badge sq="var(--amber)" si="alert">
      Check keys
    </Badge>
  ) : (
    <Badge sq="var(--green)">Connected</Badge>
  );
}

function StorageCell({ b }: { b: WsBucket }) {
  if (b.stats === undefined) return <Sk w={56} h={11} />;
  if (!b.stats) return <span className="f">-</span>;
  if (b.limitBytes)
    return (
      <>
        <span style={{ flex: 1 }}>
          <Meter p={(b.stats.bytes / b.limitBytes) * 100} />
        </span>
        <span className="f num nowrap">
          {fmtBytes(b.stats.bytes)} of {fmtBytes(b.limitBytes)}
        </span>
      </>
    );
  return <span className="num">{b.stats.at === null && b.stats.bytes === 0 ? <span className="f" title="Not measured yet">-</span> : fmtBytes(b.stats.bytes)}</span>;
}

export function BucketsScreen({
  buckets,
  envs,
  loading,
  error,
  onRetry,
  canManage,
  mark,
  quota,
  add,
  addLabel,
  upsell,
  ops,
}: {
  buckets: WsBucket[] | undefined;
  envs: WsEnv[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  canManage: boolean;
  /** The Openinary mark, for managed buckets. */
  mark?: React.ReactNode;
  quota?: { used: number; limit: number; freeBytes?: number };
  add: AddOptions;
  addLabel: string;
  upsell?: React.ReactNode;
  ops: BucketOps;
}) {
  const [detail, setDetail] = useState<string | null>(null);
  const [form, setForm] = useState<{ editing: WsBucket | null } | null>(null);
  const [renaming, setRenaming] = useState<WsBucket | null>(null);
  const [removing, setRemoving] = useState<WsBucket | null>(null);
  const list = loading ? SAMPLE_BUCKETS : (buckets ?? []);
  const envOf = (b: WsBucket) => envs.find((e) => e.id === b.envId) ?? null;
  const shown = list.find((b) => b.id === detail) ?? null;

  const measured = list.filter((b) => b.stats);
  const total = measured.reduce((a, b) => a + (b.stats?.bytes ?? 0), 0);
  const files = measured.reduce((a, b) => a + (b.stats?.files ?? 0), 0);
  const usedEnvs = envs.filter((e) => list.some((b) => b.envId === e.id));
  const statsLoading = loading || list.some((b) => b.stats === undefined);

  const openAdd = () => (add.canAdd ? setForm({ editing: null }) : add.onUpgrade?.());

  const rowMenu = (b: WsBucket) => (
    <Menu title={b.name} trigger={<More aria-label={`${b.name} actions`} />}>
      <MenuItem icon="assets" onSelect={() => ops.open(b)}>
        Open in Assets
      </MenuItem>
      {canManage && (
        <>
          {b.canDefault !== false && ops.setDefault && (
            <MenuItem
              icon="check"
              checked={b.isDefault}
              dim={b.isDefault}
              disabled={b.isDefault}
              onSelect={() => void quietly(() => ops.setDefault!(b), "Couldn't change the default", `${b.name} is the default bucket`)}
            >
              Default bucket
            </MenuItem>
          )}
          {b.canRename !== false && (
            <MenuItem icon="pick" onSelect={() => setRenaming(b)}>
              Rename
            </MenuItem>
          )}
          {b.canEditKeys && (
            <MenuItem icon="key" kbd={b.status === "check" ? "needed" : undefined} onSelect={() => setForm({ editing: b })}>
              {b.status === "check" ? "Update keys…" : "Edit keys…"}
            </MenuItem>
          )}
          {b.canEnv !== false && envs.length > 0 && (
            <>
              <MenuSep />
              <MenuLabel>Environment</MenuLabel>
              {envs.map((e) => (
                <MenuItem
                  key={e.id}
                  icon={<EnvDotIcon color={e.color} />}
                  checked={b.envId === e.id}
                  onSelect={() => void quietly(() => ops.setEnv(b, b.envId === e.id ? null : e.id), "Couldn't change the environment")}
                >
                  {e.name}
                </MenuItem>
              ))}
            </>
          )}
        </>
      )}
      <MenuItem icon="refresh" onSelect={() => void quietly(() => ops.measure(b), "Couldn't measure this bucket", `${b.name} measured`)}>
        Measure storage again
      </MenuItem>
      {canManage && b.canRemove !== false && (
        <>
          <MenuSep />
          <MenuItem icon="trash" danger={!b.isDefault} dim={b.isDefault} disabled={b.isDefault} onSelect={() => setRemoving(b)}>
            {b.managed ? "Delete" : "Disconnect"}
            {b.isDefault ? " (set another default first)" : ""}
          </MenuItem>
        </>
      )}
    </Menu>
  );

  return (
    <SettingsPage
      title="Buckets"
      acts={
        canManage && (add.canAdd || add.onUpgrade) ? (
          <Btn v="pri" icon="plus" onClick={openAdd}>
            {addLabel}
          </Btn>
        ) : undefined
      }
    >
      <Skeleton loading={statsLoading} id="buckets-stats" label="Loading storage">
      <div className="card stats ws-stats" style={{ marginBottom: "var(--secgap)" }}>
        <div className="stat">
          <div className="k">Buckets</div>
          <div className="v">
            {list.length}
            {quota && <small>of {quota.limit}</small>}
          </div>
        </div>
        <div className="stat">
          <div className="k">{quota?.freeBytes ? "Storage" : "Total storage"}</div>
          <div className="v">
            {fmtBytes(total).split(" ")[0]} <small>{fmtBytes(total).split(" ")[1]}</small>
            {quota?.freeBytes ? <small>of {fmtBytes(quota.freeBytes)}</small> : null}
          </div>
        </div>
        <div className="stat">
          <div className="k">Assets</div>
          <div className="v">{fmtCount(files)}</div>
        </div>
        <div className="stat">
          <div className="k">Environments</div>
          <div className="ws-envtags">
            {usedEnvs.length ? (
              usedEnvs.map((e) => <EnvTag key={e.id} env={e} />)
            ) : (
              <span className="f" style={{ fontSize: 12 }}>
                None yet
              </span>
            )}
          </div>
        </div>
      </div>
      </Skeleton>

      <Table
        cols={[
          {
            h: "Name",
            w: "minmax(0,1.5fr)",
            cell: (b) => (
              <>
                <span className="bdot" style={{ background: b.status === "check" ? "var(--ink4)" : "var(--green)" }} />
                <span className="trunc">{b.name}</span>
                {b.isDefault && <Badge>Default</Badge>}
              </>
            ),
          },
          {
            h: "Provider",
            w: "minmax(0,1.3fr)",
            cell: (b) => (
              <>
                <ProviderLogo id={b.provider} size={20} mark={mark} />
                <span className="trunc">{providerName(b.provider)}</span>
              </>
            ),
          },
          { h: "Environment", w: "120px", cell: (b) => <EnvTag env={envOf(b)} /> },
          {
            h: "Assets",
            w: "80px",
            r: true,
            cell: (b) =>
              b.stats === undefined ? <Sk w={32} h={11} /> : <span className="num">{b.stats ? fmtCount(b.stats.files) : "-"}</span>,
          },
          { h: "Storage", w: "minmax(0,1.2fr)", cell: (b) => <StorageCell b={b} /> },
          { h: "Status", w: "130px", cell: (b) => <StatusBadge b={b} /> },
          { h: "", w: "28px", cell: (b) => rowMenu(b) },
        ]}
        rows={buckets}
        rowKey={(b) => b.id}
        onRow={(b) => setDetail(b.id)}
        loading={loading}
        sample={SAMPLE_BUCKETS}
        id="buckets"
        label="Loading buckets"
        error={error}
        onRetry={onRetry}
        empty="No bucket yet."
        mobile={{
          icon: (b) => <ProviderLogo id={b.provider} size={28} mark={mark} />,
          primary: (b) => (
            <span className="ws-cell">
              <span className="trunc">{b.name}</span>
              {b.isDefault && <Badge>Default</Badge>}
            </span>
          ),
          sub: [(b) => (envOf(b) ? <EnvTag env={envOf(b)} /> : null), (b) => providerName(b.provider)],
          tr: (b) => (b.stats === undefined ? <Sk w={56} h={11} /> : b.stats ? fmtBytes(b.stats.bytes) : null),
          trs: (b) => <StatusBadge b={b} />,
          act: (b) => rowMenu(b),
        }}
      />
      {upsell}

      <BucketDetail
        bucket={shown}
        envs={envs}
        mark={mark}
        canManage={canManage}
        ops={ops}
        onClose={() => setDetail(null)}
        onRename={setRenaming}
        onRemove={setRemoving}
        onEditKeys={(b) => setForm({ editing: b })}
      />
      <BucketForm
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
        editing={form?.editing ?? null}
        envs={envs}
        add={add}
        addLabel={addLabel}
        ops={ops}
        list={buckets ?? []}
      />
      <RenameModal bucket={renaming} onClose={() => setRenaming(null)} onRename={(b, n) => ops.rename(b, n)} />
      <RemoveModal
        bucket={removing}
        onClose={() => setRemoving(null)}
        onRemove={async (b) => {
          await ops.remove(b);
          if (detail === b.id) setDetail(null);
        }}
      />
    </SettingsPage>
  );
}

/** An environment's dot where a menu item's icon goes. */
function EnvDotIcon({ color }: { color: string }) {
  return (
    <span className="i ws-envicon" aria-hidden>
      <EnvDot color={color} />
    </span>
  );
}

// ---------- details ----------

function BucketDetail({
  bucket: b,
  envs,
  mark,
  canManage,
  ops,
  onClose,
  onRename,
  onRemove,
  onEditKeys,
}: {
  bucket: WsBucket | null;
  envs: WsEnv[];
  mark?: React.ReactNode;
  canManage: boolean;
  ops: BucketOps;
  onClose: () => void;
  onRename: (b: WsBucket) => void;
  onRemove: (b: WsBucket) => void;
  onEditKeys: (b: WsBucket) => void;
}) {
  const [measuring, setMeasuring] = useState(false);
  const [clearing, setClearing] = useState(false);
  // Kept while the modal plays its exit, so it doesn't empty out.
  const last = useRef<WsBucket | null>(null);
  if (b) last.current = b;
  const x = b ?? last.current;
  if (!x) return null;
  const env = envs.find((e) => e.id === x.envId) ?? null;
  const s = x.stats;
  const stored = s ? s.bytes + s.cacheBytes : 0;
  const pf = s && stored > 0 ? Math.round((s.bytes / stored) * 100) : 100;
  const stat = (k: string, v: React.ReactNode, n?: React.ReactNode, c?: string) => (
    <div className="stat" style={{ padding: "12px 16px" }}>
      <div className="k" style={{ justifyContent: "flex-start", gap: 6 }}>
        {c && <i className="ws-sq" style={{ background: c }} />}
        {k}
      </div>
      <div className="v num" style={{ fontSize: 15 }}>
        {s === undefined ? <Sk w={50} h={14} /> : v}
      </div>
      {n != null && (
        <div className="f num" style={{ fontSize: 12, marginTop: 2 }}>
          {s === undefined ? <Sk w={60} h={10} /> : n}
        </div>
      )}
    </div>
  );
  const plural = (n: number, w: string) => `${n.toLocaleString("en-US")} ${w}${n === 1 ? "" : "s"}`;

  return (
    <Modal
      open={!!b}
      onOpenChange={(o) => !o && onClose()}
      width={520}
      icon={
        <span className="ficon" style={{ width: 36, height: 36, background: "#fff" }}>
          <ProviderLogo id={x.provider} size={20} mark={mark} />
        </span>
      }
      title={
        <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span className="trunc">{x.name}</span>
          {x.isDefault && <Badge>Default</Badge>}
        </span>
      }
      desc={x.desc ?? (x.where ? <>{providerName(x.provider)} · <span className="mono">{x.where}</span></> : providerName(x.provider))}
      foot={
        <>
          {canManage && x.canRemove !== false && (
            <Btn
              v="ghost danger"
              className="ws-foot-danger"
              disabled={x.isDefault}
              title={x.isDefault ? "Set another default first" : undefined}
              onClick={() => onRemove(x)}
            >
              {x.managed ? "Delete bucket" : "Disconnect"}
            </Btn>
          )}
          <span style={{ marginLeft: "auto" }} />
          {canManage && x.canDefault !== false && ops.setDefault && !x.isDefault && (
            <Btn onClick={() => void quietly(() => ops.setDefault!(x), "Couldn't change the default", `${x.name} is the default bucket`)}>
              Set as default
            </Btn>
          )}
          {canManage && x.canRename !== false && <Btn onClick={() => onRename(x)}>Rename</Btn>}
          {canManage && x.canEditKeys && (
            <Btn v={x.status === "check" ? "pri" : undefined} onClick={() => onEditKeys(x)}>
              {x.status === "check" ? "Update keys" : "Edit connection"}
            </Btn>
          )}
          {!canManage && (
            <Btn v="pri" onClick={() => ops.open(x)}>
              Open in Assets
            </Btn>
          )}
        </>
      }
    >
      <div className="card">
        <div className="stats" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
          {stat("Stored", s ? fmtBytes(stored) : "-")}
          {stat("Files", s ? fmtBytes(s.bytes) : "-", s ? plural(s.files, "file") : "", "var(--acc)")}
          {stat("Cache", s ? fmtBytes(s.cacheBytes) : "-", s ? (s.cacheFiles ? plural(s.cacheFiles, "file") : "No cached files") : "", "#a78bfa")}
        </div>
        <div className="ws-measure">
          <div className="split" style={{ flex: 1, height: 6 }}>
            <i style={{ flex: pf, background: "var(--acc)" }} />
            {pf < 100 && <i style={{ flex: 100 - pf, background: "#a78bfa" }} />}
          </div>
          <span className="f nowrap" style={{ fontSize: 12 }}>
            {s?.at ? `Measured ${ago(s.at).toLowerCase()}` : s === null ? "Couldn't measure" : "Not measured yet"}
          </span>
          <Btn
            v="ic ghost sm"
            aria-label="Measure again"
            loading={measuring}
            style={{ margin: "-4px -6px -4px -8px" }}
            onClick={async () => {
              setMeasuring(true);
              await quietly(() => ops.measure(x), "Couldn't measure this bucket");
              setMeasuring(false);
            }}
          >
            {!measuring && <I n="refresh" s="s" />}
          </Btn>
        </div>
      </div>
      <div className="card">
        <div className="row" style={{ borderTop: 0 }}>
          <div className="t">
            <b>Status</b>
          </div>
          <StatusBadge b={x} />
        </div>
        <div className="row">
          <div className="t">
            <b>Environment</b>
          </div>
          {canManage && x.canEnv !== false ? (
            <EnvMenu
              envs={envs}
              value={x.envId}
              ops={ops.env}
              align="end"
              onPick={(id) => void quietly(() => ops.setEnv(x, id), "Couldn't change the environment")}
              trigger={
                <Btn style={{ gap: 8 }} aria-label="Environment">
                  {env ? <EnvTag env={env} /> : <span className="f">None</span>}
                  <I n="down" s="xs" />
                </Btn>
              }
            />
          ) : (
            <EnvTag env={env} />
          )}
        </div>
        <div className="row">
          <div className="t">
            <b>Cache</b>
            <span className="f">Transformed files are rebuilt on the next request.</span>
          </div>
          <HoldButton
            disabled={!canManage || !s || s.cacheBytes === 0 || clearing}
            loading={clearing}
            onHeld={async () => {
              setClearing(true);
              const freed = s ? fmtBytes(s.cacheBytes) : "";
              await quietly(() => ops.clearCache(x), "Couldn't clear the cache", `Cache of ${x.name} cleared${freed ? `, ${freed} freed` : ""}`);
              setClearing(false);
            }}
          >
            Hold to clear
          </HoldButton>
        </div>
      </div>
      <div>
        <span className="lbl" style={{ marginBottom: 8 }}>
          {x.managed ? "Storage" : "Connection"}
        </span>
        <div className="card">
          <dl className="kv ws-kv">
            {x.details.map(([k, v]) => (
              <div key={k} style={{ display: "contents" }}>
                <dt>{k}</dt>
                <dd className="trunc">{v}</dd>
              </div>
            ))}
            <dt>Bucket ID</dt>
            <dd className="trunc">
              <CopyMono value={x.id} />
            </dd>
            {x.createdAt && (
              <>
                <dt>Created</dt>
                <dd>{longDate(x.createdAt)}</dd>
              </>
            )}
          </dl>
        </div>
      </div>
    </Modal>
  );
}

export function CopyMono({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="ws-copy mono"
      title="Copy"
      onClick={async () => {
        if (await copyText(value)) {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        }
      }}
    >
      <span className="trunc">{label ?? value}</span>
      <CopyIcon done={done} s="xs" />
    </button>
  );
}

/** The prototype's "Hold to clear": a press held for a second, filling up. */
function HoldButton({
  disabled,
  loading,
  onHeld,
  children,
}: {
  disabled: boolean;
  loading?: boolean;
  onHeld: () => void;
  children: React.ReactNode;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
  };
  const start = () => {
    if (disabled || timer.current) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setHolding(false);
      onHeld();
    }, 1100);
  };
  useEffect(() => stop, []);
  return (
    <Btn
      className={cx("ws-hold", holding && "on")}
      disabled={disabled}
      loading={loading}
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
      <span className="ws-hold-fill" aria-hidden />
      <span style={{ position: "relative" }}>{children}</span>
    </Btn>
  );
}

// ---------- rename, delete ----------

function RenameModal({
  bucket,
  onClose,
  onRename,
}: {
  bucket: WsBucket | null;
  onClose: () => void;
  onRename: (b: WsBucket, name: string) => Promise<unknown>;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  if (bucket && bucket.id !== lastId) {
    setLastId(bucket.id);
    setName(bucket.name);
  }
  const close = () => {
    setLastId(null);
    onClose();
  };
  const submit = async () => {
    const n = name.trim();
    if (!bucket || !n || busy) return;
    if (n === bucket.name) return close();
    setBusy(true);
    try {
      await onRename(bucket, n);
      toast.success("Bucket renamed");
      close();
    } catch (e) {
      toast.error(errorOf(e, "Couldn't rename the bucket"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={!!bucket}
      onOpenChange={(o) => !o && close()}
      title="Rename bucket"
      desc="Only its name in Openinary changes. Its URLs and files stay the same."
      width={400}
      foot={
        <>
          <Btn onClick={close}>Cancel</Btn>
          <Btn v="pri" loading={busy} disabled={!name.trim()} onClick={() => void submit()}>
            Save
          </Btn>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <span className="lbl">Name</span>
        <input className="input" autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-label="Bucket name" />
      </form>
    </Modal>
  );
}

function RemoveModal({
  bucket,
  onClose,
  onRemove,
}: {
  bucket: WsBucket | null;
  onClose: () => void;
  onRemove: (b: WsBucket) => Promise<unknown>;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const last = useRef<WsBucket | null>(null);
  if (bucket) last.current = bucket;
  const b = bucket ?? last.current;
  if (!b) return null;
  const close = () => {
    if (busy) return;
    setTyped("");
    onClose();
  };
  const ok = !b.managed || typed === b.name;
  const go = async () => {
    if (!ok || busy) return;
    setBusy(true);
    try {
      await onRemove(b);
      toast.success(b.managed ? `Deleted ${b.name}` : `Disconnected ${b.name}`);
      setTyped("");
      onClose();
    } catch (e) {
      toast.error(errorOf(e, b.managed ? "Couldn't delete the bucket" : "Couldn't disconnect the bucket"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={!!bucket}
      onOpenChange={(o) => !o && close()}
      width={420}
      icon={
        <span className="okmark" style={{ background: "var(--red-bg)", color: "var(--red)" }}>
          <I n="trash" s="s" />
        </span>
      }
      title={b.managed ? `Delete ${b.name}?` : `Disconnect ${b.name}?`}
      desc={b.managed ? "It can't be undone." : undefined}
      foot={
        <>
          <Btn onClick={close}>Cancel</Btn>
          <Btn v="ws-danger-solid" loading={busy} disabled={!ok} onClick={() => void go()}>
            {b.managed ? "Delete bucket" : "Disconnect"}
          </Btn>
        </>
      }
    >
      {b.managed ? (
        <>
          <div className="hint">
            <I n="alert" s="s" />
            <span>Every file and folder in it, its cached transformations and the API keys limited to it are deleted.</span>
          </div>
          <div>
            <span className="lbl">
              Type <b style={{ fontWeight: 500 }}>{b.name}</b> to confirm
            </span>
            <input className="input" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Bucket name" />
          </div>
        </>
      ) : (
        <div className="hint">
          <I n="db" s="s" />
          <span>
            Openinary forgets this bucket, its keys and the API keys limited to it, and its URLs stop working. Nothing in your
            own bucket is deleted: connect it again to get its files back.
          </span>
        </div>
      )}
    </Modal>
  );
}

// ---------- add, connect, edit ----------

const R2_HOST = /^https:\/\/([a-f0-9]{32})\.r2\.cloudflarestorage\.com$/;

type Draft = {
  provider: ProviderId;
  region: string;
  endpoint: string | null;
  bucketName: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
  name: string;
};

function draftOf(c: BucketView | null | undefined, name = ""): Draft {
  if (!c) return { provider: "r2", region: "", endpoint: null, bucketName: "", prefix: "", accessKeyId: "", secretAccessKey: "", name };
  const p = providerById(c.provider);
  const region = p.id === "r2" ? (c.endpoint?.match(R2_HOST)?.[1] ?? "") : c.region;
  const derived = p.endpointFor(region);
  return {
    provider: p.id,
    region,
    endpoint: p.id === "other" || (c.endpoint ?? null) !== derived ? (c.endpoint ?? "") : null,
    bucketName: c.bucketName,
    prefix: c.prefix ?? "",
    accessKeyId: "",
    secretAccessKey: "",
    name: c.name,
  };
}

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

function BucketForm({
  open,
  onOpenChange,
  editing,
  envs,
  add,
  addLabel,
  ops,
  list,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing: WsBucket | null;
  envs: WsEnv[];
  add: AddOptions;
  addLabel: string;
  ops: BucketOps;
  list: WsBucket[];
}) {
  // Remounted per open, so each one starts from the bucket as saved.
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (open) setNonce((n) => n + 1);
  }, [open]);
  return open ? <FormBody key={nonce} {...{ onOpenChange, editing, envs, add, addLabel, ops, list }} /> : null;
}

function FormBody({
  onOpenChange,
  editing,
  envs,
  add,
  addLabel,
  ops,
  list,
}: {
  onOpenChange: (o: boolean) => void;
  editing: WsBucket | null;
  envs: WsEnv[];
  add: AddOptions;
  addLabel: string;
  ops: BucketOps;
  list: WsBucket[];
}) {
  const managedOpt = editing ? undefined : add.managed;
  const initial = draftOf(editing?.connection, editing?.name);
  const [kind, setKind] = useState<"managed" | "own">(managedOpt ? "managed" : "own");
  const kindRef = useSlide<HTMLDivElement>();
  const [d, setD] = useState(initial);
  const [envId, setEnvId] = useState<string | null>(editing?.envId ?? null);
  const [showSecret, setShowSecret] = useState(false);
  const [step, setStep] = useState<"form" | "testing" | "error" | "done">("form");
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; name: string } | null>(null);
  const set = (c: Partial<Draft>) => {
    setD((x) => ({ ...x, ...c }));
    if (step === "error") setStep("form");
    setErr(null);
  };
  const locked = kind === "own" && managedOpt !== undefined && !managedOpt.externalAllowed;
  const p = providerById(d.provider);
  const region = p.fixedRegion ?? d.region.trim();
  const derived = region ? p.endpointFor(region) : null;
  const endpoint = d.endpoint ?? derived;
  const changed =
    !editing ||
    (["provider", "region", "endpoint", "bucketName", "prefix"] as const).some((k) => d[k] !== initial[k]) ||
    d.accessKeyId !== "" ||
    d.secretAccessKey !== "";
  const keys = d.accessKeyId.trim() !== "" && d.secretAccessKey !== "";
  const name = d.name.trim() || (kind === "managed" ? "" : d.bucketName.trim() || p.label);
  const testing = step === "testing";
  const ready =
    kind === "managed"
      ? !testing && name !== ""
      : !locked &&
        !testing &&
        d.bucketName.trim() !== "" &&
        (p.id === "aws" || p.id === "other" || region !== "" || !!d.endpoint) &&
        (p.id !== "other" || !!d.endpoint?.trim()) &&
        (!changed || keys) &&
        (changed || name !== initial.name || envId !== (editing?.envId ?? null));

  const submit = async () => {
    if (!ready) return;
    setStep("testing");
    try {
      const change: WsBucketChange =
        kind === "managed"
          ? { managed: true, name }
          : changed
            ? {
                name,
                provider: p.id,
                region: p.regionSent?.(region) ?? (region || "auto"),
                endpoint: endpoint?.trim() || null,
                bucketName: d.bucketName.trim(),
                prefix: d.prefix.trim(),
                accessKeyId: d.accessKeyId.trim(),
                secretAccessKey: d.secretAccessKey,
              }
            : { name };
      const saved = await ops.save(change, editing, envId);
      if (editing || kind === "managed") {
        toast.success(editing ? "Bucket saved" : `${saved.name} created`);
        onOpenChange(false);
        return;
      }
      setDone(saved);
      setStep("done");
    } catch (e) {
      setErr(errorOf(e, "Could not save this bucket"));
      setStep("error");
    }
  };

  const field = (label: React.ReactNode, inner: React.ReactNode, help?: React.ReactNode) => (
    <div>
      <span className="lbl">{label}</span>
      {inner}
      {help && <div className="help">{help}</div>}
    </div>
  );
  const input = (k: keyof Draft, o: { ph?: string; mono?: boolean; bad?: boolean; type?: string; label: string } ) => (
    <input
      className={cx("input", o.mono && "mono", o.bad && "bad")}
      value={d[k] ?? ""}
      placeholder={o.ph}
      type={o.type}
      aria-label={o.label}
      autoComplete={o.type === "password" ? "new-password" : "off"}
      spellCheck={false}
      onChange={(e) => set({ [k]: e.target.value } as Partial<Draft>)}
    />
  );
  const title = editing ? (editing.status === "check" ? "Update keys" : "Edit connection") : addLabel === "Connect bucket" ? "Connect a bucket" : "Add a bucket";

  if (step === "done" && done) {
    return (
      <Modal
        open
        onOpenChange={onOpenChange}
        title={`${done.name} is connected`}
        icon={
          <span className="okmark">
            <I n="check" />
          </span>
        }
        foot={
          <>
            {ops.setDefault && (
              <Btn
                style={{ marginRight: "auto" }}
                onClick={() => {
                  const b = list.find((x) => x.id === done.id);
                  if (b) void quietly(() => ops.setDefault!(b), "Couldn't change the default", `${done.name} is the default bucket`);
                  onOpenChange(false);
                }}
              >
                Set as default
              </Btn>
            )}
            <Btn onClick={() => onOpenChange(false)}>Close</Btn>
            <Btn
              v="pri"
              onClick={() => {
                const b = list.find((x) => x.id === done.id);
                onOpenChange(false);
                if (b) ops.open(b);
              }}
            >
              Open in Assets
            </Btn>
          </>
        }
      >
        <div className="card">
          <div className="row" style={{ borderTop: 0 }}>
            <ProviderLogo id={p.id} size={24} />
            <div className="t">
              <b className="trunc">{done.name}</b>
              <span className="f mono trunc" style={{ display: "block" }}>
                {p.label} · {d.bucketName.trim()}
                {d.prefix.trim() ? `/${d.prefix.trim()}` : ""}
              </span>
            </div>
            <Badge sq="var(--green)">Connected</Badge>
          </div>
          <div className="stats" style={{ gridTemplateColumns: "repeat(2,1fr)", borderTop: "1px solid var(--line2)" }}>
            <div className="stat">
              <div className="k">Environment</div>
              <div className="v" style={{ fontSize: 14 }}>
                <EnvTag env={envs.find((e) => e.id === envId)} />
              </div>
            </div>
            <div className="stat">
              <div className="k">Billed by</div>
              <div className="v" style={{ fontSize: 14 }}>
                {p.label}
              </div>
            </div>
          </div>
        </div>
      </Modal>
    );
  }

  const seg = managedOpt && (
    <div ref={kindRef} className="seg full" role="radiogroup" aria-label="Where files live">
      <span className="seg-ind" aria-hidden />
      {(
        [
          ["managed", "db", "Managed by Openinary"],
          ["own", "globe", "Your own bucket"],
        ] as const
      ).map(([k, i, l]) => (
        <button key={k} type="button" role="radio" aria-checked={kind === k} className={cx(kind === k && "on")} onClick={() => setKind(k)}>
          <I n={i} s="s" />
          {l}
        </button>
      ))}
    </div>
  );

  const envField = field(
    <>
      Environment <span className="f">· optional</span>
    </>,
    <EnvField envs={envs} value={envId} onPick={setEnvId} ops={ops.env} />,
  );

  return (
    <Modal
      open
      onOpenChange={(o) => !o && !testing && onOpenChange(false)}
      title={title}
      width={kind === "managed" || locked ? 460 : 500}
      foot={
        locked ? (
          <Btn onClick={() => onOpenChange(false)}>Cancel</Btn>
        ) : (
          <>
            <span className="f" style={{ fontSize: 12, marginRight: "auto" }}>
              {testing ? (kind === "managed" ? "Creating…" : "Uploading a test file…") : step === "error" ? "Nothing was saved." : ""}
            </span>
            <Btn onClick={() => onOpenChange(false)} disabled={testing}>
              Cancel
            </Btn>
            <Btn v="pri" loading={testing} disabled={!ready && !testing} onClick={() => void submit()}>
              {testing
                ? kind === "managed"
                  ? "Creating…"
                  : "Checking keys…"
                : step === "error"
                  ? "Try again"
                  : editing
                    ? "Save"
                    : kind === "managed"
                      ? "Create bucket"
                      : "Connect bucket"}
            </Btn>
          </>
        )
      }
    >
      <form
        className="ws-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {seg}
        {kind === "managed" ? (
          <>
            {field(
              "Name",
              <input className="input" autoFocus maxLength={60} placeholder="media-campaigns" value={d.name} onChange={(e) => set({ name: e.target.value })} aria-label="Name" />,
              managedOpt?.region ? `Openinary stores the files for you in ${managedOpt.region}.` : undefined,
            )}
            {envField}
          </>
        ) : locked ? (
          <div className="upsell">
            <div style={{ display: "flex", gap: 4 }}>
              {PROVIDERS.slice(0, 6).map((x) => (
                <ProviderLogo key={x.id} id={x.id} size={22} />
              ))}
            </div>
            <p>Free includes one bucket, managed by Openinary. Add more, or connect your own S3 bucket, with pay as you go.</p>
            {add.onUpgrade && (
              <div>
                <Btn
                  v="pri sm"
                  onClick={() => {
                    onOpenChange(false);
                    add.onUpgrade?.();
                  }}
                >
                  Enable pay as you go
                </Btn>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="grid2">
              {field(
                "Provider",
                <ProviderPicker value={p.id} onChange={(id) => set({ provider: id, endpoint: null, region: "" })} />,
              )}
              {p.id === "other"
                ? field("Endpoint", input("endpoint", { ph: "https://s3.example.com", mono: true, label: "Endpoint" }))
                : p.fixedRegion
                  ? <span />
                  : field(
                      p.regionLabel,
                      input("region", { ph: p.regionPlaceholder, mono: true, label: p.regionLabel }),
                    )}
            </div>
            {p.id !== "other" && (
              <div className="help" style={{ marginTop: -6 }}>
                {d.endpoint !== null ? (
                  <span className="ws-endpoint">
                    <input
                      className="input mono"
                      value={d.endpoint}
                      placeholder="https://s3.example.com"
                      aria-label="Endpoint"
                      onChange={(e) => set({ endpoint: e.target.value })}
                    />
                    <button type="button" className="ws-link" onClick={() => set({ endpoint: null })}>
                      Use the {p.label} endpoint
                    </button>
                  </span>
                ) : (
                  <>
                    Sends to <span className="mono">{endpoint ? hostOf(endpoint) : region ? `s3.${region}.amazonaws.com` : "…"}</span>
                    {" · "}
                    <button type="button" className="ws-link" onClick={() => set({ endpoint: endpoint ?? "" })}>
                      Change endpoint
                    </button>
                  </>
                )}
              </div>
            )}
            <div className="grid2">
              {field("Bucket", input("bucketName", { ph: "my-media", mono: true, bad: step === "error", label: "Bucket" }))}
              {field(
                <>
                  Folder <span className="f">· optional</span>
                </>,
                input("prefix", { ph: "openinary", mono: true, label: "Folder" }),
              )}
            </div>
            <div className="grid2">
              {field("Access key", input("accessKeyId", { ph: editing?.connection?.accessKeyHint || undefined, mono: true, label: "Access key" }))}
              {field(
                "Secret key",
                <div className="input ws-secret">
                  <input
                    className="v31-bare mono"
                    type={showSecret ? "text" : "password"}
                    value={d.secretAccessKey}
                    placeholder={editing ? "Unchanged" : undefined}
                    autoComplete="new-password"
                    spellCheck={false}
                    aria-label="Secret key"
                    onChange={(e) => set({ secretAccessKey: e.target.value })}
                  />
                  <button type="button" className="f" aria-label={showSecret ? "Hide secret key" : "Show secret key"} onClick={() => setShowSecret((v) => !v)}>
                    <I n={showSecret ? "eyeoff" : "eye"} s="xs" />
                  </button>
                </div>,
              )}
            </div>
            <div className="grid2">
              {field(
                "Name in Openinary",
                <input className="input" maxLength={60} placeholder={d.bucketName.trim() || p.label} value={d.name} onChange={(e) => set({ name: e.target.value })} aria-label="Name in Openinary" />,
              )}
              {editing ? <span /> : envField}
            </div>
            {editing && changed && !keys && (
              <div className="help" style={{ marginTop: -4 }}>
                Changing the connection needs both keys again: the secret key is never sent back to the browser.
              </div>
            )}
            {!editing && (
              <div className="help" style={{ marginTop: -4 }}>
                Use keys that can only reach this bucket. Connecting uploads a small test file to check they work.
              </div>
            )}
          </>
        )}
        {step === "error" && err && (
          <div className="callout ws-bad" role="alert">
            <I n="alert" />
            <div style={{ fontSize: 12 }}>
              <b>{kind === "managed" ? "Couldn't create the bucket" : `Couldn't connect to ${p.label}`}</b>
              <div className="q">{err}</div>
            </div>
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function ProviderPicker({ value, onChange }: { value: ProviderId; onChange: (id: ProviderId) => void }) {
  const p = providerById(value);
  return (
    <Menu
      align="start"
      title="Provider"
      trigger={
        <button type="button" className="input ws-field" aria-label="Provider">
          <ProviderLogo id={p.id} />
          <span className="trunc" style={{ flex: 1, textAlign: "left" }}>
            {p.label}
          </span>
          <I n="updown" s="xs" />
        </button>
      }
    >
      <MenuLabel>S3-compatible providers</MenuLabel>
      <div className="ws-provlist">
        {PROVIDERS.map((x) => (
          <MenuItem key={x.id} icon={<ProviderLogo id={x.id} />} checked={x.id === value} onSelect={() => onChange(x.id)}>
            {x.label}
          </MenuItem>
        ))}
      </div>
    </Menu>
  );
}
