"use client";

/** The Assets screen's small dialogs: a name (rename, new folder), a destination (move), a confirmation (delete). */
import { useStorageLevel } from "@openinary/ui";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "skullet/react";

import { Modal } from "../overlays";
import { Btn, I } from "../primitives";
import { type Entry, describe, parentOf } from "./actions";

/** Drawn under the skeleton while a level's folders load. Never shown. */
const SAMPLE_FOLDERS = ["Product photos", "Campaigns", "Team"].map((name) => ({ name, path: `sample:${name}` }));

const splitExt = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
};

export function NameModal({
  open,
  onOpenChange,
  title,
  initial = "",
  keepExtension,
  label = "Name",
  confirm,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  initial?: string;
  /** Files: the extension stays, only the base name is edited. */
  keepExtension?: boolean;
  label?: string;
  confirm: string;
  /** Resolves to an error message to show, or null when done. */
  onSubmit: (name: string) => Promise<string | null>;
}) {
  const [base, ext] = keepExtension ? splitExt(initial) : [initial, ""];
  const [value, setValue] = useState(base);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setValue(base);
    setError(null);
    const id = setTimeout(() => ref.current?.select(), 30);
    return () => clearTimeout(id);
    // biome-ignore lint/correctness/useExhaustiveDependencies: reset on open only
  }, [open]);

  const name = value.trim();
  const invalid = !name ? null : /[/\\]/.test(name) ? "A name can't contain / or \\" : null;
  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name || invalid || busy) return;
    if (name === base) return onOpenChange(false);
    setBusy(true);
    const err = await onSubmit(`${name}${ext}`);
    setBusy(false);
    if (err) setError(err);
    else onOpenChange(false);
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      width={400}
      foot={
        <>
          <Btn onClick={() => onOpenChange(false)}>Cancel</Btn>
          <Btn v="pri" loading={busy} disabled={!name || !!invalid} onClick={() => submit()}>
            {confirm}
          </Btn>
        </>
      }
    >
      <form onSubmit={submit}>
        <label className="lbl" htmlFor="v31-name">
          {label}
        </label>
        <div className="input as-field">
          <input
            id="v31-name"
            ref={ref}
            className="v31-bare"
            value={value}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
          />
          {ext && <span className="f mono">{ext}</span>}
        </div>
        {(invalid || error) && (
          <div className="help" role="alert" style={{ color: "var(--red)" }}>
            {invalid || error}
          </div>
        )}
      </form>
    </Modal>
  );
}

/** Browse folders one level at a time; "Move here" picks the level shown. */
export function MoveModal({
  open,
  onOpenChange,
  entries,
  from,
  onMove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: Entry[];
  /** The folder they are in now: moving there does nothing. */
  from: string;
  onMove: (destination: string) => Promise<boolean>;
}) {
  const [at, setAt] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setAt("");
  }, [open]);
  const { data, error, refetch } = useStorageLevel(at);
  const loading = !data && !error;
  // A folder can't go inside itself or below it.
  const moving = new Set(entries.filter((e) => e.kind === "folder").map((e) => e.path));
  const inside = (p: string) => [...moving].some((m) => p === m || p.startsWith(`${m}/`));
  const crumbs = at ? at.split("/") : [];
  const same = at === from;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Move ${describe(entries)}`}
      width={440}
      foot={
        <>
          <span className="f" style={{ fontSize: 12, marginRight: "auto" }}>
            {same ? "They are already here." : null}
          </span>
          <Btn onClick={() => onOpenChange(false)}>Cancel</Btn>
          <Btn
            v="pri"
            loading={busy}
            disabled={same || inside(at)}
            onClick={async () => {
              setBusy(true);
              const ok = await onMove(at);
              setBusy(false);
              if (ok) onOpenChange(false);
            }}
          >
            Move here
          </Btn>
        </>
      }
    >
      <div className="as-mvpath">
        <button type="button" className="q" onClick={() => setAt("")}>
          All assets
        </button>
        {crumbs.map((c, i) => (
          <span key={crumbs.slice(0, i + 1).join("/")} style={{ display: "contents" }}>
            <I n="right" s="xs" />
            <button type="button" className="q trunc" onClick={() => setAt(crumbs.slice(0, i + 1).join("/"))}>
              {c}
            </button>
          </span>
        ))}
      </div>
      <div className="ulist as-mvlist" role="group" aria-label="Folders">
        <Skeleton loading={loading} id={`move-folders:${at}`} label="Loading folders">
        {at && (
          <button type="button" className="urow" onClick={() => setAt(parentOf(at))}>
            <span className="ficon">
              <I n="left" s="s" />
            </span>
            <span className="q">Back</span>
          </button>
        )}
        {error ? (
          <div className="empty">
            Couldn't load the folders.{" "}
            <button type="button" className="q" style={{ textDecoration: "underline" }} onClick={() => refetch()}>
              Try again
            </button>
          </div>
        ) : data && !data.folders.length ? (
          <div className="empty">No folders in here</div>
        ) : (
          (data?.folders ?? SAMPLE_FOLDERS).map((f) => (
            <button
              key={f.path}
              type="button"
              className="urow"
              disabled={inside(f.path)}
              onClick={() => setAt(f.path)}
            >
              <span className="ficon">
                <I n="folder" s="s" />
              </span>
              <span className="trunc" style={{ flex: 1, textAlign: "left" }}>
                {f.name}
              </span>
              <I n="right" s="s" className="f" />
            </button>
          ))
        )}
        </Skeleton>
      </div>
    </Modal>
  );
}

export function ConfirmModal({
  open,
  onOpenChange,
  title,
  desc,
  confirm,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  desc?: React.ReactNode;
  confirm: string;
  onConfirm: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      desc={desc}
      width={420}
      icon={
        <span className="okmark" style={{ background: "var(--red-bg)", color: "var(--red)" }}>
          <I n="trash" s="s" />
        </span>
      }
      foot={
        <>
          <Btn onClick={() => onOpenChange(false)}>Cancel</Btn>
          <Btn
            v="as-danger"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              setBusy(false);
              onOpenChange(false);
            }}
          >
            {confirm}
          </Btn>
        </>
      }
    >
      <div className="hint">
        <I n="alert" s="s" />
        <span>This can't be undone.</span>
      </div>
    </Modal>
  );
}
