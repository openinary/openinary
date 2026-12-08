"use client";

/**
 * Settings > Log export (self-hosted): where delivery logs are sent. Every
 * destination is an OTLP/HTTP endpoint plus the headers that authenticate to
 * it, so any OpenTelemetry backend works; the presets only pre-fill the form.
 * Header values are write-only: the list shows a hint, an edit leaves a
 * field empty to keep what is stored.
 */
import {
  LOG_DESTINATION_PRESETS,
  type LogDestinationPreset,
  type LogDestinationProvider,
  logPresetById,
} from "@openinary/core/log-destination";
import { useState } from "react";
import { toast } from "sonner";

import { Menu, MenuItem, MenuSep, Modal } from "../../overlays";
import { Btn, cx, I, More } from "../../primitives";
import { SettingsPage } from "../account/frame";
import { Table } from "./table";
import { shortDate } from "./util";

export type WsLogDestination = {
  id: string;
  name: string;
  /** "env": the OTEL_* variables, shown read-only. */
  source: "env" | "dashboard";
  provider: LogDestinationProvider | "env";
  endpoint: string;
  headers: { name: string; hint: string }[];
  enabled: boolean;
  createdAt: string | null;
};

export type WsLogDestinationChange = {
  name: string;
  provider: LogDestinationProvider;
  endpoint: string;
  /** value null: keep the stored one (editing only). */
  headers: { name: string; value: string | null }[];
  enabled: boolean;
};

export type LogExportOps = {
  /** Rejects with the server's message when the endpoint refuses the test log. */
  save: (change: WsLogDestinationChange, editing: WsLogDestination | null) => Promise<unknown>;
  setEnabled: (d: WsLogDestination, enabled: boolean) => Promise<unknown>;
  test: (d: WsLogDestination) => Promise<unknown>;
  remove: (d: WsLogDestination) => Promise<unknown>;
};

const DOCS = "https://openinary.dev/docs/configuration/opentelemetry";

const errorOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

const providerLabel = (d: WsLogDestination) =>
  d.source === "env" ? "OTEL_* variables" : (logPresetById(d.provider)?.label ?? "OTLP endpoint");

const SAMPLE: WsLogDestination[] = [
  {
    id: "sample",
    name: "Production logs",
    source: "dashboard",
    provider: "otlp",
    endpoint: "https://logs.example.com/v1/logs",
    headers: [],
    enabled: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

export function LogExportScreen({
  destinations,
  loading,
  error,
  onRetry,
  canManage,
  ops,
}: {
  destinations: WsLogDestination[] | undefined;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  canManage: boolean;
  ops: LogExportOps;
}) {
  const [editing, setEditing] = useState<WsLogDestination | "new" | null>(null);
  const [removing, setRemoving] = useState<WsLogDestination | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  const toggle = async (d: WsLogDestination) => {
    setToggling(d.id);
    try {
      await ops.setEnabled(d, !d.enabled);
      toast.success(d.enabled ? `Stopped sending to ${d.name}` : `Sending to ${d.name}`);
    } catch (e) {
      toast.error(errorOf(e, "Couldn't change the destination"));
    } finally {
      setToggling(null);
    }
  };

  const test = async (d: WsLogDestination) => {
    const id = toast.loading(`Sending a test log to ${d.name}…`);
    try {
      await ops.test(d);
      toast.success(`${d.name} took the test log`, { id });
    } catch (e) {
      toast.error(errorOf(e, "The test log was refused"), { id });
    }
  };

  const menu = (d: WsLogDestination) =>
    d.source === "env" || !canManage ? null : (
      <Menu title={d.name} trigger={<More aria-label={`${d.name} actions`} />}>
        <MenuItem icon="pick" onSelect={() => setEditing(d)}>
          Edit
        </MenuItem>
        <MenuItem icon="zap" onSelect={() => void test(d)}>
          Send a test log
        </MenuItem>
        <MenuSep />
        <MenuItem icon="trash" danger onSelect={() => setRemoving(d)}>
          Remove
        </MenuItem>
      </Menu>
    );

  const status = (d: WsLogDestination) =>
    d.source === "env" ? (
      <span className="tag blue">Environment</span>
    ) : (
      <button
        type="button"
        role="switch"
        aria-checked={d.enabled}
        aria-label={d.enabled ? `Stop sending to ${d.name}` : `Send to ${d.name}`}
        className={cx("toggle", d.enabled && "on", (!canManage || toggling === d.id) && "dis")}
        disabled={!canManage || toggling === d.id}
        onClick={() => void toggle(d)}
      />
    );

  return (
    <SettingsPage
      title="Log export"
      acts={
        canManage && (
          <Btn v="pri" icon="plus" onClick={() => setEditing("new")}>
            Add destination
          </Btn>
        )
      }
    >
      <div className="card" style={{ marginBottom: "var(--secgap)" }}>
        <div className="row" style={{ borderTop: 0 }}>
          <div className="t">
            <b>Send every delivery to your own tools</b>
            <span>
              One OpenTelemetry log record per request, to as many destinations as you like: Axiom, Grafana,
              Honeycomb, Datadog through a Collector, or anything else that speaks OTLP. Off until you add one.
            </span>
          </div>
          <a className="btn" href={DOCS} target="_blank" rel="noreferrer">
            <I n="docs" />
            Docs
            <I n="ext" className="f" />
          </a>
        </div>
      </div>
      <Table
        cols={[
          {
            h: "Name",
            w: "minmax(0,1.1fr)",
            cell: (d) => (
              <span className="ws-cell" style={{ flexDirection: "column", alignItems: "flex-start", gap: 2 }}>
                <span className="trunc">{d.name}</span>
                <span className="f trunc" style={{ fontSize: 12 }}>
                  {providerLabel(d)}
                </span>
              </span>
            ),
          },
          { h: "Endpoint", w: "minmax(0,1.6fr)", cell: (d) => <span className="mono q trunc">{d.endpoint}</span> },
          { h: "Added", w: "110px", cell: (d) => <span className="q">{d.createdAt ? shortDate(d.createdAt) : "-"}</span> },
          { h: "Sending", w: "90px", sk: 28, cell: status },
          { h: "", w: "28px", sk: 0, cell: menu },
        ]}
        rows={destinations}
        rowKey={(d) => d.id}
        loading={loading}
        sample={SAMPLE}
        id="log-destinations"
        label="Loading log destinations"
        error={error}
        onRetry={onRetry}
        empty="No destination yet. Logs stay on this server until you add one."
        mobile={{
          icon: () => (
            <span className="ficon" style={{ width: 28, height: 28 }}>
              <I n="plug2" s="s" />
            </span>
          ),
          primary: (d) => <span className="trunc">{d.name}</span>,
          sub: [(d) => providerLabel(d), (d) => <span className="mono">{d.endpoint}</span>],
          tr: status,
          act: menu,
        }}
      />
      <DestinationEditor
        target={editing}
        onClose={() => setEditing(null)}
        save={async (change) => {
          await ops.save(change, editing === "new" ? null : editing);
        }}
      />
      <Modal
        open={!!removing}
        onOpenChange={(o) => !o && setRemoving(null)}
        width={420}
        icon={
          <span className="okmark" style={{ background: "var(--red-bg)", color: "var(--red)" }}>
            <I n="trash" s="s" />
          </span>
        }
        title={`Remove ${removing?.name ?? "this destination"}?`}
        desc="Nothing more is sent to it. Logs it already received stay where they are."
        foot={
          <>
            <Btn onClick={() => setRemoving(null)}>Cancel</Btn>
            <Btn
              v="ws-danger-solid"
              onClick={async () => {
                if (!removing) return;
                try {
                  await ops.remove(removing);
                  toast.success(`Removed ${removing.name}`);
                  setRemoving(null);
                } catch (e) {
                  toast.error(errorOf(e, "Couldn't remove the destination"));
                }
              }}
            >
              Remove
            </Btn>
          </>
        }
      >
        {null}
      </Modal>
    </SettingsPage>
  );
}

type HeaderRow = { name: string; value: string; hint?: string; placeholder?: string; help?: string };

const rowsFor = (preset: LogDestinationPreset): HeaderRow[] =>
  preset.headers.map((h) => ({ name: h.name, value: "", placeholder: h.placeholder, help: h.hint }));

function DestinationEditor({
  target,
  onClose,
  save,
}: {
  target: WsLogDestination | "new" | null;
  onClose: () => void;
  save: (change: WsLogDestinationChange) => Promise<void>;
}) {
  const editing = target && target !== "new" ? target : null;
  const [lastTarget, setLastTarget] = useState<typeof target>(null);
  const [provider, setProvider] = useState<LogDestinationProvider>("otlp");
  const [name, setName] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [busy, setBusy] = useState(false);

  // Fill the form each time it opens, from the destination or a blank one.
  if (target !== lastTarget) {
    setLastTarget(target);
    if (target) {
      const p = editing ? (editing.provider as LogDestinationProvider) : "otlp";
      setProvider(p);
      setName(editing?.name ?? "");
      setEndpoint(editing?.endpoint ?? "");
      setHeaders(editing ? editing.headers.map((h) => ({ name: h.name, value: "", hint: h.hint })) : []);
    }
  }

  const preset = logPresetById(provider) ?? LOG_DESTINATION_PRESETS[0];

  const pick = (p: LogDestinationPreset) => {
    setProvider(p.id);
    if (!editing) {
      // A blank or untouched name follows the provider.
      if (!name || LOG_DESTINATION_PRESETS.some((x) => x.label === name)) setName(p.id === "otlp" ? "" : p.label);
      setEndpoint(p.endpoint);
      setHeaders(rowsFor(p));
    }
  };

  const setHeader = (i: number, change: Partial<HeaderRow>) =>
    setHeaders((rows) => rows.map((r, j) => (j === i ? { ...r, ...change } : r)));

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await save({
        name: name.trim(),
        provider,
        endpoint: endpoint.trim(),
        headers: headers
          .filter((h) => h.name.trim() || h.value.trim())
          // An existing header left empty keeps its stored value.
          .map((h) => ({ name: h.name.trim(), value: h.value.trim() ? h.value.trim() : h.hint ? null : "" })),
        enabled: editing?.enabled ?? true,
      });
      toast.success(editing ? `Saved ${name.trim()}` : `${name.trim()} took a test log and is receiving deliveries`);
      onClose();
    } catch (e) {
      toast.error(errorOf(e, "Couldn't save the destination"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!target}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={editing ? `Edit ${editing.name}` : "Add a log destination"}
      desc="Saving sends one test log: a destination that refuses it isn't saved."
      width={540}
      foot={
        <>
          <Btn onClick={onClose} disabled={busy}>
            Cancel
          </Btn>
          <Btn v="pri" loading={busy} disabled={!name.trim() || !endpoint.trim()} onClick={() => void submit()}>
            {editing ? "Save" : "Test and add"}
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
          <span className="lbl">Provider</span>
          <Menu
            align="start"
            title="Provider"
            trigger={
              <button type="button" className="input ws-field" aria-label="Provider">
                <span className="trunc" style={{ flex: 1, textAlign: "left" }}>
                  {preset.label}
                </span>
                <I n="updown" s="xs" />
              </button>
            }
          >
            {LOG_DESTINATION_PRESETS.map((p) => (
              <MenuItem key={p.id} checked={p.id === provider} onSelect={() => pick(p)}>
                {p.label}
              </MenuItem>
            ))}
          </Menu>
          {preset.docs && (
            <div className="help">
              <a href={preset.docs} target="_blank" rel="noreferrer">
                Where {preset.label} shows its endpoint and keys
              </a>
            </div>
          )}
        </div>
        <div>
          <span className="lbl">Name</span>
          <input
            className="input"
            maxLength={48}
            placeholder="Production logs"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Name"
          />
        </div>
        <div>
          <span className="lbl">OTLP logs endpoint</span>
          <input
            className="input mono"
            placeholder={preset.endpoint || "https://collector.example.com/v1/logs"}
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            aria-label="OTLP logs endpoint"
            spellCheck={false}
          />
          {preset.endpointHint && <div className="help">{preset.endpointHint}</div>}
        </div>
        <div>
          <span className="lbl">Headers</span>
          <div style={{ display: "grid", gap: 8 }}>
            {headers.map((h, i) => (
              <div key={i}>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,0.9fr) minmax(0,1.3fr) 28px", gap: 8 }}>
                  <input
                    className="input mono"
                    placeholder="Authorization"
                    value={h.name}
                    onChange={(e) => setHeader(i, { name: e.target.value })}
                    aria-label={`Header ${i + 1} name`}
                    spellCheck={false}
                  />
                  <input
                    className="input mono"
                    type="password"
                    autoComplete="off"
                    placeholder={h.hint ? `${h.hint} (unchanged)` : (h.placeholder ?? "Value")}
                    value={h.value}
                    onChange={(e) => setHeader(i, { value: e.target.value })}
                    aria-label={`${h.name || `Header ${i + 1}`} value`}
                  />
                  <Btn
                    v="ic sm ghost"
                    aria-label={`Remove ${h.name || "header"}`}
                    onClick={() => setHeaders((rows) => rows.filter((_, j) => j !== i))}
                  >
                    <I n="x" />
                  </Btn>
                </div>
                {h.help && <div className="help">{h.help}</div>}
              </div>
            ))}
            <div>
              <Btn v="sm" icon="plus" onClick={() => setHeaders((rows) => [...rows, { name: "", value: "" }])}>
                Add header
              </Btn>
            </div>
          </div>
          <div className="help">Values are encrypted on this server and never shown again.</div>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
