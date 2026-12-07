"use client";

/**
 * Settings › General (prototype general(), H15 / H15s / H29): the workspace's
 * logo, name and default bucket for everyone in it; on self-hosted the public
 * URL, on Cloud the danger zone.
 */
import { useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { Menu, MenuItem, MenuLabel } from "../../overlays";
import { Btn, I, Sec, WsLogo } from "../../primitives";
import { errText, PickImage, TextField } from "./form";
import { SettingsPage } from "./frame";
import { ConfirmModal } from "./modals";

export interface WorkspaceInfo {
  name: string;
  logo: string | null;
}

export interface DefaultBucketPick {
  /** Undefined while loading. */
  buckets: { id: string; name: string }[] | undefined;
  current: string | null | undefined;
  onPick: (id: string) => Promise<void>;
  /** Shown instead of the menu when the default can't be changed here (STORAGE_* on self-hosted). */
  locked?: React.ReactNode;
}

const NAME_MAX = 60;
// Drawn under the skeletons while loading, never shown.
const SAMPLE_WS: WorkspaceInfo = { name: "Sample workspace", logo: null };
const SAMPLE_BUCKETS = [{ id: "sample", name: "sample-bucket" }];

export function GeneralView({
  workspace,
  error,
  onRetry,
  canEdit,
  onSave,
  onLogo,
  onRemoveLogo,
  defaultBucket,
  publicUrl,
  onDelete,
  deleteHint,
}: {
  workspace: WorkspaceInfo | undefined;
  error?: string | null;
  onRetry?: () => void;
  canEdit: boolean;
  onSave: (name: string) => Promise<void>;
  onLogo: (file: File) => Promise<void>;
  onRemoveLogo: () => Promise<void>;
  defaultBucket?: DefaultBucketPick;
  /** Self-hosted: where files are delivered from, set in .env. */
  publicUrl?: string | null;
  /** Cloud, owner only: deletes the workspace. */
  onDelete?: () => Promise<void>;
  deleteHint?: React.ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState<"up" | "rm" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const ws = workspace ?? SAMPLE_WS;
  const name = draft ?? ws.name;
  const trimmed = name.trim();
  const dirty = !!workspace && draft !== null && trimmed !== workspace.name;
  const invalid = draft !== null && !trimmed;

  const save = async () => {
    if (!dirty || invalid) return;
    setSaving(true);
    try {
      await onSave(trimmed);
      setDraft(null);
      toast.success("Workspace saved");
    } catch (e) {
      toast.error(errText(e, "Couldn't save the workspace"));
    } finally {
      setSaving(false);
    }
  };
  const logo = async (run: () => Promise<void>, kind: "up" | "rm", done: string) => {
    setLogoBusy(kind);
    try {
      await run();
      toast.success(done);
    } catch (e) {
      toast.error(errText(e, "Couldn't update the logo"));
    } finally {
      setLogoBusy(null);
    }
  };

  return (
    <SettingsPage
      title="General"
      form
      className="sa"
      acts={
        canEdit && (
          <Btn v="pri" icon="check" loading={saving} disabled={!dirty || invalid} onClick={save}>
            Save
          </Btn>
        )
      }
    >
      {error ? (
        <div className="card">
          <div className="row" style={{ borderTop: 0 }}>
            <div className="t">
              <b>Couldn’t load the workspace</b>
              <span className="f">{error}</span>
            </div>
            {onRetry && <Btn onClick={onRetry}>Try again</Btn>}
          </div>
        </div>
      ) : (
        <Skeleton
          loading={!workspace || publicUrl === null || (!!defaultBucket && (!defaultBucket.buckets || defaultBucket.current === undefined))}
          id="general"
          label="Loading the workspace"
        >
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="row sa-pic">
            <span className="sa-wslogo">
              <WsLogo name={ws.name || "Workspace"} logo={ws.logo} size={44} />
            </span>
            <div className="t">
              <b>Logo</b>
              <span className="f">Shown to everyone in the workspace menu.</span>
            </div>
            {canEdit && (
              <>
                <PickImage
                  disabled={!workspace || !!logoBusy}
                  loading={logoBusy === "up"}
                  onFile={(file) => logo(() => onLogo(file), "up", "Logo updated")}
                >
                  Upload
                </PickImage>
                {workspace?.logo && (
                  <Btn disabled={!!logoBusy} loading={logoBusy === "rm"} onClick={() => logo(onRemoveLogo, "rm", "Logo removed")}>
                    Remove
                  </Btn>
                )}
              </>
            )}
          </div>
          <div className="row sa-block">
            <TextField
              label="Workspace name"
              value={name}
              maxLength={NAME_MAX}
              readOnly={!canEdit}
              onChange={(e) => setDraft(e.target.value)}
              error={invalid ? "The workspace needs a name." : undefined}
            />
          </div>
          {defaultBucket && (
            <div className="row sa-block">
              <BucketField pick={defaultBucket} canEdit={canEdit} />
            </div>
          )}
          {publicUrl !== undefined && (
            <div className="row sa-block">
              <span className="lbl">Public URL</span>
              <div className="input mono sa-ro">
                <span className="trunc">{publicUrl ?? "https://cdn.example.com"}</span>
                <span className="r f sa-note">Set in .env</span>
              </div>
            </div>
          )}
        </form>
        </Skeleton>
      )}

      {onDelete && workspace && (
        <>
          <Sec title="Danger zone" />
          <div className="card sa-danger">
            <div className="row" style={{ borderTop: 0 }}>
              <div className="t">
                <b>Delete workspace</b>
                <span className="f">{deleteHint}</span>
              </div>
              <Btn v="danger" icon="trash" onClick={() => setDeleting(true)}>
                Delete workspace
              </Btn>
            </div>
          </div>
          <ConfirmModal
            open={deleting}
            onOpenChange={setDeleting}
            title={`Delete ${workspace.name}?`}
            desc="It can’t be undone."
            hint={deleteHint}
            typeToConfirm={workspace.name}
            action="Delete workspace"
            onConfirm={onDelete}
          />
        </>
      )}
    </SettingsPage>
  );
}

function BucketField({ pick, canEdit }: { pick: DefaultBucketPick; canEdit: boolean }) {
  const [busy, setBusy] = useState(false);
  const loading = !pick.buckets || pick.current === undefined;
  const buckets = pick.buckets ?? SAMPLE_BUCKETS;
  const current = loading ? SAMPLE_BUCKETS[0].id : pick.current;
  const cur = buckets?.find((b) => b.id === current);
  const label = (
    <>
      <span className="bdot" style={{ background: "var(--green)" }} />
      <span className="trunc" style={{ flex: 1, textAlign: "left" }}>
        {cur?.name ?? (buckets?.length === 0 ? "This server's disk" : "None")}
      </span>
    </>
  );
  return (
    <>
      <span className="lbl">Default bucket</span>
      {pick.locked || !canEdit || buckets.length < 2 ? (
        <div className="input sa-ro">
          {label}
          {pick.locked && <span className="r f sa-note">{pick.locked}</span>}
        </div>
      ) : (
        <Menu
          align="start"
          title="Default bucket"
          trigger={
            <button type="button" className="input sa-select" aria-busy={busy || undefined} disabled={busy}>
              {label}
              <I n={busy ? "refresh" : "down"} s="s" className="r f" />
            </button>
          }
        >
          <MenuLabel>Opens first for everyone</MenuLabel>
          {buckets.map((b) => (
            <MenuItem
              key={b.id}
              icon={<span className="bdot" style={{ background: "var(--green)" }} />}
              checked={b.id === current}
              onSelect={async () => {
                if (b.id === current) return;
                setBusy(true);
                try {
                  await pick.onPick(b.id);
                  toast.success(`${b.name} is now the default bucket`);
                } catch (e) {
                  toast.error(errText(e, "Couldn't change the default bucket"));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {b.name}
            </MenuItem>
          ))}
        </Menu>
      )}
    </>
  );
}
