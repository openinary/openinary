"use client";

/**
 * Settings > API keys (prototype keys(), apikeyModal()): the base URL, the
 * keys with who made them, and a key made once and shown once.
 */
import { useRef, useState } from "react";
import { toast } from "sonner";

import { Menu, MenuItem, MenuSep, Modal } from "../../overlays";
import { Btn, cx, I, More, useSlide } from "../../primitives";
import { SettingsPage } from "../account/frame";
import { EnvDot, type WsEnv } from "./envs";
import { Table } from "./table";
import { ago, copyText, envTag, shortDate } from "./util";

export type WsKey = {
  id: string;
  name: string | null;
  /** The key's first characters, as stored. */
  start: string | null;
  bucketId: string;
  createdBy: string | null;
  lastUsed: string | null;
  createdAt: string;
  expiresAt: string | null;
};

// Drawn under the skeleton while the keys load: the real rows, with sample values.
const SAMPLE_KEYS: WsKey[] = [1, 2].map((i) => ({
  id: `sample-${i}`,
  name: "Production key",
  start: "opn_live",
  bucketId: "",
  createdBy: "person@example.com",
  lastUsed: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  expiresAt: null,
}));

export type KeyBucket = { id: string; name: string; env?: WsEnv | null };

const EXPIRES = [
  [30, "30 days"],
  [90, "90 days"],
  [365, "1 year"],
] as const;

const errorOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function KeysScreen({
  keys,
  loading,
  error,
  onRetry,
  baseUrl,
  buckets,
  defaultBucket,
  ops,
}: {
  keys: WsKey[] | undefined;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  baseUrl: string | null;
  buckets: KeyBucket[];
  /** Picked first in the form: the bucket being browsed. */
  defaultBucket: string | null;
  ops: {
    /** Returns the new key, shown once. */
    create: (name: string, bucketId: string, days: number) => Promise<string>;
    rename: (id: string, name: string) => Promise<unknown>;
    revoke: (id: string) => Promise<unknown>;
  };
}) {
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<WsKey | null>(null);
  const [revoking, setRevoking] = useState<WsKey | null>(null);
  const bucketOf = (id: string) => buckets.find((b) => b.id === id);
  const masked = (k: WsKey) => `${k.start ?? ""}••••`;
  const expired = (k: WsKey) => !!k.expiresAt && new Date(k.expiresAt).getTime() < Date.now();

  const menu = (k: WsKey) => (
    <Menu title={k.name ?? "API key"} trigger={<More aria-label={`${k.name ?? "API key"} actions`} />}>
      <MenuItem icon="pick" onSelect={() => setRenaming(k)}>
        Rename
      </MenuItem>
      <MenuItem
        icon="copy"
        onSelect={async () => {
          if (await copyText(k.id)) toast.success("Key ID copied");
        }}
      >
        Copy key ID
      </MenuItem>
      <MenuSep />
      <MenuItem icon="trash" danger onSelect={() => setRevoking(k)}>
        Revoke
      </MenuItem>
    </Menu>
  );

  const bucketCell = (k: WsKey) => {
    const b = bucketOf(k.bucketId);
    return b ? <span className="q trunc">{b.name}</span> : <span className="f">Disconnected bucket</span>;
  };

  return (
    <SettingsPage
      title="API keys"
      acts={
        <Btn v="pri" icon="plus" onClick={() => setCreating(true)}>
          Create key
        </Btn>
      }
    >
      <div className="card" style={{ marginBottom: "var(--secgap)" }}>
        <div className="row" style={{ borderTop: 0 }}>
          <div className="t">
            <b>Base URL</b>
          </div>
          <div className="input mono ws-baseurl">
            <span className="trunc">{baseUrl ?? "…"}</span>
            <span className="r">
              <Btn
                v="ic sm"
                aria-label="Copy base URL"
                disabled={!baseUrl}
                onClick={async () => {
                  if (baseUrl && (await copyText(baseUrl))) toast.success("Base URL copied");
                }}
              >
                <I n="copy" s="xs" />
              </Btn>
            </span>
          </div>
        </div>
        <div className="row">
          <div className="t">
            <b>API reference</b>
          </div>
          <a className="btn" href="https://openinary.dev/docs/api-reference" target="_blank" rel="noreferrer">
            <I n="docs" />
            View API reference
            <I n="ext" className="f" />
          </a>
        </div>
      </div>
      <Table
        cols={[
          { h: "Name", w: "minmax(0,1.4fr)", cell: (k) => <span className="trunc">{k.name ?? "API key"}</span> },
          {
            h: "Key",
            w: "minmax(0,1.3fr)",
            cell: (k) => (
              <span className="ws-cell">
                <span className="mono q trunc">{masked(k)}</span>
                {expired(k) && (
                  <span className="tag red" style={{ flex: "none" }}>
                    Expired
                  </span>
                )}
              </span>
            ),
          },
          { h: "Bucket", w: "minmax(0,1fr)", cell: bucketCell },
          { h: "Created by", w: "minmax(0,1fr)", cell: (k) => <span className="q trunc">{k.createdBy ?? "-"}</span> },
          { h: "Last used", w: "110px", cell: (k) => <span className="q">{k.lastUsed ? ago(k.lastUsed) : "Never"}</span> },
          { h: "Created", w: "110px", cell: (k) => <span className="q">{shortDate(k.createdAt)}</span> },
          { h: "", w: "28px", sk: 0, cell: menu },
        ]}
        rows={keys}
        rowKey={(k) => k.id}
        loading={loading}
        sample={SAMPLE_KEYS}
        id="api-keys"
        label="Loading API keys"
        error={error}
        onRetry={onRetry}
        empty="No API key yet. Create one to upload and manage files from your own code."
        mobile={{
          icon: () => (
            <span className="ficon" style={{ width: 28, height: 28 }}>
              <I n="key" s="s" />
            </span>
          ),
          primary: (k) => <span className="trunc">{k.name ?? "API key"}</span>,
          sub: [(k) => <span className="mono">{masked(k)}</span>, (k) => bucketOf(k.bucketId)?.name ?? "Disconnected bucket"],
          tr: (k) => (k.lastUsed ? ago(k.lastUsed) : "Never used"),
          trs: (k) => k.createdBy,
          act: menu,
        }}
      />
      <CreateKey open={creating} onOpenChange={setCreating} buckets={buckets} defaultBucket={defaultBucket} create={ops.create} />
      <RenameKey k={renaming} onClose={() => setRenaming(null)} rename={ops.rename} />
      <Modal
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        width={420}
        icon={
          <span className="okmark" style={{ background: "var(--red-bg)", color: "var(--red)" }}>
            <I n="trash" s="s" />
          </span>
        }
        title={`Revoke ${revoking?.name ?? "this key"}?`}
        desc="Anything still using it stops working right away. It can't be undone."
        foot={
          <>
            <Btn onClick={() => setRevoking(null)}>Cancel</Btn>
            <RevokeButton
              onRevoke={async () => {
                if (!revoking) return;
                await ops.revoke(revoking.id);
                toast.success(`Revoked ${revoking.name ?? "the key"}`);
                setRevoking(null);
              }}
            />
          </>
        }
      >
        {null}
      </Modal>
    </SettingsPage>
  );
}

function RevokeButton({ onRevoke }: { onRevoke: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Btn
      v="ws-danger-solid"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await onRevoke();
        } catch (e) {
          toast.error(errorOf(e, "Couldn't revoke the key"));
        } finally {
          setBusy(false);
        }
      }}
    >
      Revoke key
    </Btn>
  );
}

function CreateKey({
  open,
  onOpenChange,
  buckets,
  defaultBucket,
  create,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  buckets: KeyBucket[];
  defaultBucket: string | null;
  create: (name: string, bucketId: string, days: number) => Promise<string>;
}) {
  const [name, setName] = useState("");
  const [bucket, setBucket] = useState<string | null>(null);
  const [days, setDays] = useState<number>(365);
  const daysRef = useSlide<HTMLDivElement>();
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ key: string; name: string; bucket: string } | null>(null);
  const [show, setShow] = useState(false);
  const last = useRef(made);
  if (made) last.current = made;
  const picked = buckets.find((b) => b.id === (bucket ?? defaultBucket)) ?? buckets[0];

  const close = () => {
    onOpenChange(false);
    // After the exit, so the modal doesn't change under it.
    setTimeout(() => {
      setMade(null);
      setName("");
      setBucket(null);
      setDays(365);
      setShow(false);
    }, 200);
  };
  const submit = async () => {
    if (!name.trim() || !picked || busy) return;
    setBusy(true);
    try {
      const key = await create(name.trim(), picked.id, days);
      setMade({ key, name: name.trim(), bucket: picked.name });
    } catch (e) {
      toast.error(errorOf(e, "Couldn't create the key"));
    } finally {
      setBusy(false);
    }
  };

  const shown = made ?? (open ? null : last.current);
  if (shown)
    return (
      <Modal
        open={open}
        onOpenChange={(o) => !o && close()}
        title="Copy your key now"
        desc="It won't be shown again."
        icon={
          <span className="okmark">
            <I n="key" s="s" />
          </span>
        }
        foot={
          <Btn v="pri" onClick={close}>
            Done
          </Btn>
        }
      >
        <div>
          <span className="lbl">
            <span className="keylbl">
              <I n="folder" s="xs" />
              {shown.name}
              <span className="f">·</span>
              <I n="db" s="xs" />
              {shown.bucket}
            </span>
          </span>
          <div className="input keyf" style={{ height: 34, gap: 10, padding: "0 4px" }}>
            <Btn
              v="sm"
              icon="copy"
              onClick={async () => {
                if (await copyText(shown.key)) toast.success("Key copied");
                else toast.error("Couldn't copy: select the key and copy it");
              }}
            >
              Copy
            </Btn>
            <span className="mono trunc" style={{ flex: 1, minWidth: 0, fontSize: 12, userSelect: "all" }}>
              {show ? (
                shown.key
              ) : (
                <>
                  {shown.key.slice(0, 12)}
                  <span className="f">••••••••••••••••••••••••</span>
                </>
              )}
            </span>
            <Btn v="ic sm ghost" aria-label={show ? "Hide key" : "Show key"} title={show ? "Hide key" : "Show key"} onClick={() => setShow((v) => !v)}>
              <I n={show ? "eyeoff" : "eye"} />
            </Btn>
          </div>
        </div>
      </Modal>
    );

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && !busy && close()}
      title="Create an API key"
      foot={
        <>
          <Btn onClick={close} disabled={busy}>
            Cancel
          </Btn>
          <Btn v="pri" loading={busy} disabled={!name.trim() || !picked} onClick={() => void submit()}>
            Create key
          </Btn>
        </>
      }
    >
      <form
        className="ws-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div>
          <span className="lbl">Name</span>
          <input className="input" autoFocus maxLength={32} placeholder="Staging uploads" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        </div>
        <div>
          <span className="lbl">Bucket</span>
          <Menu
            align="start"
            title="Bucket"
            trigger={
              <button type="button" className="input ws-field" aria-label="Bucket" disabled={!buckets.length}>
                <span className="bdot" style={{ background: "var(--green)" }} />
                <span className="trunc" style={{ flex: 1, textAlign: "left" }}>
                  {picked?.name ?? "No bucket"}
                </span>
                {picked?.env && <span className={cx("tag", envTag(picked.env.color))}>{picked.env.name}</span>}
                <I n="updown" s="xs" />
              </button>
            }
          >
            {buckets.map((b) => (
              <MenuItem key={b.id} icon={b.env ? <EnvIconDot color={b.env.color} /> : "db"} checked={picked?.id === b.id} onSelect={() => setBucket(b.id)}>
                <span className="trunc">{b.name}</span>
                {b.env && <span className={cx("tag", envTag(b.env.color))} style={{ marginLeft: "auto" }}>{b.env.name}</span>}
              </MenuItem>
            ))}
          </Menu>
          <div className="help">The key reads and writes this bucket only.</div>
        </div>
        <div>
          <span className="lbl">Expires</span>
          <div ref={daysRef} className="seg full" role="radiogroup" aria-label="Expires">
            <span className="seg-ind" aria-hidden />
            {EXPIRES.map(([d, l]) => (
              <button key={d} type="button" role="radio" aria-checked={days === d} className={cx(days === d && "on")} onClick={() => setDays(d)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function EnvIconDot({ color }: { color: string }) {
  return (
    <span className="i ws-envicon" aria-hidden>
      <EnvDot color={color} />
    </span>
  );
}

function RenameKey({ k, onClose, rename }: { k: WsKey | null; onClose: () => void; rename: (id: string, name: string) => Promise<unknown> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);
  if (k && k.id !== lastId) {
    setLastId(k.id);
    setName(k.name ?? "");
  }
  const close = () => {
    setLastId(null);
    onClose();
  };
  const submit = async () => {
    if (!k || !name.trim() || busy) return;
    setBusy(true);
    try {
      await rename(k.id, name.trim());
      toast.success("Key renamed");
      close();
    } catch (e) {
      toast.error(errorOf(e, "Couldn't rename the key"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={!!k}
      onOpenChange={(o) => !o && close()}
      title="Rename key"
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
        <input className="input" autoFocus maxLength={32} value={name} onChange={(e) => setName(e.target.value)} aria-label="Key name" />
      </form>
    </Modal>
  );
}
