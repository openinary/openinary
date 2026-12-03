"use client";

/**
 * Environments (prototype ENVS, envSel, popMenu "env"/"envnew"): labels an
 * account files its buckets under, each with a colour. The same picker sits
 * in the bucket form, the bucket's details and its row menu.
 */
import { useState } from "react";
import { toast } from "sonner";

import { Menu, MenuItem, MenuLabel, MenuSep, MenuSlot, Modal } from "../../overlays";
import { Btn, cx, I, Tag } from "../../primitives";
import { ENV_COLOR_NAMES, envDot, envTag } from "./util";

export type WsEnv = { id: string; name: string; color: string };

export type EnvOps = {
  create: (name: string, color: string) => Promise<WsEnv>;
  update: (id: string, change: { name?: string; color?: string }) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
};

export function EnvDot({ color }: { color?: string | null }) {
  const c = envDot(color);
  return c ? (
    <span className="bdot" style={{ background: c }} />
  ) : (
    <span className="bdot" style={{ boxShadow: "inset 0 0 0 1px var(--ink4)" }} />
  );
}

export function EnvTag({ env }: { env: WsEnv | null | undefined }) {
  return env ? <Tag c={cx(envTag(env.color), "ws-env")}>{env.name}</Tag> : <span className="f">-</span>;
}

const errorOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/**
 * The environment menu. `trigger` opens it; picking calls onPick (null: none).
 * "New environment…" turns the menu into a small form; "Manage environments"
 * opens the dialog that renames, recolours and deletes them.
 */
export function EnvMenu({
  trigger,
  envs,
  value,
  onPick,
  ops,
  align = "start",
}: {
  trigger: React.ReactElement;
  envs: WsEnv[];
  value: string | null;
  onPick: (id: string | null) => void;
  ops?: EnvOps;
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"list" | "new">("list");
  const [managing, setManaging] = useState(false);
  const toggle = (o: boolean) => {
    setOpen(o);
    if (!o) setMode("list");
  };
  return (
    <>
      <Menu trigger={trigger} title="Environment" align={align} open={open} onOpenChange={toggle} width={mode === "new" ? 262 : undefined}>
        {mode === "new" && ops ? (
          <NewEnvForm
            onCancel={() => setMode("list")}
            onCreate={async (name, color) => {
              const env = await ops.create(name, color);
              onPick(env.id);
              toggle(false);
            }}
          />
        ) : (
          <>
            <MenuLabel>Environment</MenuLabel>
            {envs.map((e) => (
              <MenuItem key={e.id} icon={<EnvDot color={e.color} />} checked={value === e.id} onSelect={() => onPick(e.id)}>
                {e.name}
              </MenuItem>
            ))}
            <MenuItem icon={<EnvDot />} checked={!value} onSelect={() => onPick(null)}>
              <span className="q">None</span>
            </MenuItem>
            {ops && (
              <>
                <MenuSep />
                <MenuItem icon="plus" keepOpen onSelect={() => setMode("new")}>
                  New environment…
                </MenuItem>
                <MenuItem icon="settings" onSelect={() => setManaging(true)}>
                  Manage environments
                </MenuItem>
              </>
            )}
          </>
        )}
      </Menu>
      {ops && <ManageEnvs open={managing} onOpenChange={setManaging} envs={envs} ops={ops} />}
    </>
  );
}

/** The prototype's envSel(): a field-like button showing the pick. */
export function EnvField({
  envs,
  value,
  onPick,
  ops,
  disabled,
}: {
  envs: WsEnv[];
  value: string | null;
  onPick: (id: string | null) => void;
  ops?: EnvOps;
  disabled?: boolean;
}) {
  const env = envs.find((e) => e.id === value);
  return (
    <EnvMenu
      envs={envs}
      value={value}
      onPick={onPick}
      ops={ops}
      trigger={
        <button type="button" className="input ws-field" disabled={disabled} aria-label="Environment">
          <EnvDot color={env?.color} />
          <span className={cx("trunc", !env && "f")} style={{ flex: 1, textAlign: "left" }}>
            {env?.name ?? "None"}
          </span>
          <I n="updown" s="xs" />
        </button>
      }
    />
  );
}

function ColorPick({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="ws-colors" role="radiogroup" aria-label="Color">
      {ENV_COLOR_NAMES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={c}
          className={cx(value === c && "on")}
          onClick={() => onChange(c)}
        >
          <span className="bdot" style={{ background: envDot(c) }} />
        </button>
      ))}
    </div>
  );
}

function NewEnvForm({ onCancel, onCreate }: { onCancel: () => void; onCreate: (name: string, color: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("violet");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await onCreate(name.trim(), color);
    } catch (e) {
      toast.error(errorOf(e, "Couldn't create the environment"));
      setBusy(false);
    }
  };
  return (
    <MenuSlot>
      <form
        className="ws-envnew"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div style={{ fontWeight: 500 }}>New environment</div>
        <label>
          <span className="lbl">Name</span>
          <input className="input" autoFocus maxLength={24} placeholder="Preview" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div>
          <span className="lbl">Color</span>
          <ColorPick value={color} onChange={setColor} />
        </div>
        <div className="ws-envnew-f">
          <Btn onClick={onCancel}>Cancel</Btn>
          <Btn v="pri" type="submit" loading={busy} disabled={!name.trim()}>
            Create
          </Btn>
        </div>
      </form>
    </MenuSlot>
  );
}

/** Rename, recolour, delete. Deleting one leaves its buckets without an environment. */
function ManageEnvs({
  open,
  onOpenChange,
  envs,
  ops,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  envs: WsEnv[];
  ops: EnvOps;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Environments"
      desc="Labels for your buckets. Nothing is served differently."
      width={440}
      foot={
        <>
          <Btn icon="plus" onClick={() => setAdding(true)} style={{ marginRight: "auto" }}>
            New environment
          </Btn>
          <Btn v="pri" onClick={() => onOpenChange(false)}>
            Done
          </Btn>
        </>
      }
    >
      <div className="tray nohead">
        <div className="tb">
          {envs.length === 0 && !adding && <div className="empty">No environment yet.</div>}
          {envs.map((e) => (
            <EnvRow key={e.id} env={e} ops={ops} />
          ))}
          {adding && <EnvRow ops={ops} onDone={() => setAdding(false)} />}
        </div>
      </div>
    </Modal>
  );
}

function EnvRow({ env, ops, onDone }: { env?: WsEnv; ops: EnvOps; onDone?: () => void }) {
  const [name, setName] = useState(env?.name ?? "");
  const [color, setColor] = useState(env?.color ?? "blue");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, fail: string) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(errorOf(e, fail));
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const n = name.trim();
    if (!n) return;
    if (!env) return run(async () => {
      await ops.create(n, color);
      onDone?.();
    }, "Couldn't create the environment");
    if (n !== env.name) return run(() => ops.update(env.id, { name: n }), "Couldn't rename it");
  };
  return (
    <div className="tr ws-envrow" style={{ gridTemplateColumns: "auto minmax(0,1fr) auto" }}>
      <Menu
        align="start"
        title="Color"
        trigger={
          <button type="button" className="ws-swatch" aria-label="Color">
            <span className="bdot" style={{ background: envDot(color) }} />
          </button>
        }
      >
        <MenuSlot>
          <div style={{ padding: 6 }}>
            <ColorPick
              value={color}
              onChange={(c) => {
                setColor(c);
                if (env) void run(() => ops.update(env.id, { color: c }), "Couldn't change the color");
              }}
            />
          </div>
        </MenuSlot>
      </Menu>
      <input
        className="input"
        maxLength={24}
        autoFocus={!env}
        placeholder="Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => env && void save()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void save();
          }
          if (e.key === "Escape" && !env) onDone?.();
        }}
        aria-label="Environment name"
      />
      {env ? (
        <Btn v="ic ghost sm" aria-label={`Delete ${env.name}`} disabled={busy} onClick={() => void run(() => ops.remove(env.id), "Couldn't delete it")}>
          <I n="trash" s="s" />
        </Btn>
      ) : (
        <Btn v="sm pri" loading={busy} disabled={!name.trim()} onClick={() => void save()}>
          Add
        </Btn>
      )}
    </div>
  );
}
