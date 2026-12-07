"use client";

/**
 * Settings > Developers > AI & MCP (prototype mcp(), H22b and H22c). Cloud
 * only: self-hosted has no MCP server. The app passes the data and actions in
 * (apps/cloud/web/src/components/settings/mcp-tab.tsx), so this file never
 * talks to an API itself.
 */
import { useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { useDashboard } from "../../../adapter";
import { Modal } from "../../overlays";
import { Avatar, Badge, Btn, cx, I, Sec, Tag } from "../../primitives";
import { SettingsPage } from "../account/frame";
import { type Col, type MobileRow, Table } from "../workspace/table";
import { ago, shortDate } from "../workspace/util";
import { AgentConnect, AgentLogo, copyWithToast } from "./agents";

export type McpToolKind = "read" | "write" | "delete";

export interface McpOverview {
  /** Owner or admin: may flip the switches and disconnect anyone's agent. */
  canManage: boolean;
  allowAgents: boolean;
  tools: { name: string; label: string; kind: McpToolKind; enabled: boolean }[];
  agents: {
    id: string;
    clientId: string;
    name: string;
    connectedAt: string;
    by: { name: string; image: string | null; me: boolean };
    /** The bucket picked on the consent screen; null follows the person's active bucket. */
    bucket: string | null;
    lastCallAt: string | null;
    calls7d: number;
  }[];
  calls: {
    id: string;
    at: string;
    clientId: string;
    agent: string;
    tool: string;
    target: string | null;
    ok: boolean;
  }[];
  lastTerms: { name: string; at: string } | null;
}

type Agent = McpOverview["agents"][number];
type Call = McpOverview["calls"][number];

/** "14:02" today, "Yesterday", then "27 Nov". */
function callTime(at: string) {
  const d = new Date(at);
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  return d.toDateString() === y.toDateString() ? "Yesterday" : shortDate(d);
}

// Drawn under the skeletons while loading, never shown.
const SAMPLE_AGENTS: Agent[] = [1, 2].map((i) => ({
  id: `sample-${i}`,
  clientId: `sample-${i}`,
  name: "Claude Code",
  connectedAt: "2026-11-27T12:00:00Z",
  by: { name: "Sample Person", image: null, me: true },
  bucket: null,
  lastCallAt: null,
  calls7d: 12,
}));
const SAMPLE_CALLS: Call[] = [1, 2, 3].map((i) => ({
  id: `sample-${i}`,
  at: "2026-11-27T12:00:00Z",
  clientId: "sample",
  agent: "Claude Code",
  tool: "list_files",
  target: "photos/",
  ok: true,
}));
const SAMPLE_TOOLS: McpOverview["tools"] = Array.from({ length: 8 }, (_, i) => ({
  name: `sample_tool_${i}`,
  label: "List files and folders",
  kind: "read",
  enabled: true,
}));

const TERMS = [
  "An agent acts as the person who connected it, with their role.",
  "It can delete files and folders for good. There is no undo.",
  "The MCP server is experimental. Agents can make mistakes.",
  "What an agent does is the responsibility of the agent and of the person who connected it.",
];

export function McpSettingsView({
  data,
  error,
  onRetry,
  serverUrl,
  agentPrompt,
  docsUrl,
  consentPreviewHref,
  onAllowAgents,
  onTool,
  onRevoke,
}: {
  data: McpOverview | undefined;
  error: string | null;
  onRetry: () => void;
  serverUrl: string;
  agentPrompt: string;
  docsUrl: string;
  consentPreviewHref: string;
  onAllowAgents: (on: boolean) => Promise<unknown>;
  onTool: (name: string, enabled: boolean) => Promise<unknown>;
  onRevoke: (id: string) => Promise<unknown>;
}) {
  const { Link } = useDashboard();
  const [connectOpen, setConnectOpen] = useState(false);
  const [revoking, setRevoking] = useState<Agent | null>(null);
  const [busyRevoke, setBusyRevoke] = useState(false);
  // Optimistic switches: shown at once, rolled back if the server refuses.
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const loading = !data && !error;
  const canManage = data?.canManage ?? false;
  const flip = async (key: string, value: boolean, run: () => Promise<unknown>) => {
    setPending((p) => ({ ...p, [key]: value }));
    try {
      await run();
    } catch (e) {
      toast.error((e as Error).message || "Couldn't save that. Try again.");
    } finally {
      setPending(({ [key]: _, ...rest }) => rest);
    }
  };
  const allow = pending.allow ?? data?.allowAgents ?? true;
  const toolOn = (t: McpOverview["tools"][number]) => pending[`tool:${t.name}`] ?? t.enabled;

  const revoke = async () => {
    if (!revoking) return;
    setBusyRevoke(true);
    try {
      await onRevoke(revoking.id);
      toast.success(`${revoking.name} is disconnected`);
      setRevoking(null);
    } catch (e) {
      toast.error((e as Error).message || "Couldn't disconnect it. Try again.");
    } finally {
      setBusyRevoke(false);
    }
  };

  const disconnectBtn = (a: Agent) =>
    canManage || a.by.me ? (
      <Btn v="sm" onClick={() => setRevoking(a)}>
        Disconnect
      </Btn>
    ) : null;

  const agentCols: Col<Agent>[] = [
    {
      h: "Agent",
      w: "minmax(0,1.6fr)",
      cell: (a) => (
        <>
          <AgentLogo name={a.name} />
          <span className="trunc">{a.name}</span>
        </>
      ),
    },
    {
      h: "Bucket",
      w: "minmax(0,1fr)",
      cell: (a) =>
        a.bucket ? (
          <span className="q trunc">{a.bucket}</span>
        ) : (
          <span className="f trunc" title="Works in the bucket its person has open">
            Active bucket
          </span>
        ),
    },
    {
      h: "Connected by",
      w: "minmax(0,1.1fr)",
      cell: (a) => (
        <>
          <Avatar name={a.by.name} image={a.by.image} size={20} />
          <span className="q trunc" title={`Connected ${shortDate(a.connectedAt)}`}>
            {a.by.me ? `${a.by.name} (you)` : a.by.name}
          </span>
        </>
      ),
    },
    { h: "Last call", w: "110px", cell: (a) => <span className="q">{a.lastCallAt ? ago(a.lastCallAt) : "Never"}</span> },
    { h: "Calls (7d)", w: "80px", r: true, cell: (a) => <span className="q num">{a.calls7d.toLocaleString("en-US")}</span> },
    { h: "", w: "104px", r: true, cell: disconnectBtn },
  ];

  const callCols: Col<Call>[] = [
    { h: "Time", w: "90px", cell: (c) => <span className="q num nowrap" title={new Date(c.at).toLocaleString()}>{callTime(c.at)}</span> },
    {
      h: "Agent",
      w: "minmax(0,1fr)",
      cell: (c) => (
        <>
          <AgentLogo name={c.agent} size={20} />
          <span className="trunc">{c.agent}</span>
        </>
      ),
    },
    { h: "Tool", w: "minmax(0,1.1fr)", cell: (c) => <span className="mono mcp-code trunc">{c.tool}</span> },
    {
      h: "Target",
      w: "minmax(0,1.6fr)",
      cell: (c) => (
        <span className="mono q mcp-code trunc" title={c.target ?? undefined}>
          {c.target ?? "Account"}
        </span>
      ),
    },
    {
      h: "Result",
      w: "90px",
      cell: (c) => (c.ok ? <Badge sq="var(--green)">Done</Badge> : <Badge dot="var(--red)">Failed</Badge>),
    },
  ];

  type Tool = McpOverview["tools"][number];
  const toolLabel = (t: Tool) => (
    <>
      <span className={cx("trunc", !toolOn(t) && "f")}>{t.label}</span>
      {t.kind === "delete" && <Tag c="red">Permanent</Tag>}
    </>
  );
  const toolSwitch = (t: Tool) => (
    <Toggle
      on={toolOn(t) && allow}
      disabled={!canManage || !allow}
      label={`${t.label}: ${toolOn(t) ? "on" : "off"}`}
      title={!canManage ? "Only an owner or admin can change this" : !allow ? "Agents are off" : undefined}
      onChange={(v) => flip(`tool:${t.name}`, v, () => onTool(t.name, v))}
    />
  );
  const toolMobile: MobileRow<Tool> = {
    primary: toolLabel,
    sub: [(t) => <span className="mono mcp-code">{t.name}</span>],
    act: toolSwitch,
  };
  const toolCols: Col<Tool>[] = [
    {
      h: "Tool",
      w: "minmax(0,1fr)",
      cell: toolLabel,
    },
    { h: "", w: "170px", r: true, cell: (t) => <span className="mono f mcp-code">{t.name}</span> },
    {
      h: "",
      w: "40px",
      r: true,
      cell: toolSwitch,
    },
  ];

  const agents = data?.agents;
  return (
    <SettingsPage
      title="AI & MCP"
      className="mcp-page"
      acts={
        <>
          <a className="btn" href={docsUrl} target="_blank" rel="noreferrer">
            <I n="docs" />
            Docs
          </a>
          <Btn v="pri" icon="plus" onClick={() => setConnectOpen(true)}>
            Connect an agent
          </Btn>
        </>
      }
    >
      {error && !data ? (
        <div className="card mcp-err" role="alert">
          <I n="alert" />
          <div className="t">
            <b>Couldn't load AI & MCP</b>
            <span className="f">{error}</span>
          </div>
          <Btn v="sm" onClick={onRetry}>
            Try again
          </Btn>
        </div>
      ) : (
        <>
          <Skeleton loading={loading} id="mcp-allow" label="Loading AI & MCP">
          <div className="card">
            <div className="row" style={{ borderTop: 0 }}>
              <div className="t">
                <b>Allow agents</b>
                {!loading && !allow && <span className="f">Agents can't call Openinary in this workspace until this is on.</span>}
              </div>
              <Toggle
                on={allow}
                disabled={!canManage}
                label="Allow agents"
                title={!canManage ? "Only an owner or admin can change this" : undefined}
                onChange={(v) => flip("allow", v, () => onAllowAgents(v))}
              />
            </div>
            <div className="row">
              <div className="t">
                <b>Server URL</b>
              </div>
              <div className="input mono mcp-url-field">
                <span className="trunc">{serverUrl}</span>
                <span className="r">
                  <Btn v="ic sm" aria-label="Copy the server URL" onClick={() => copyWithToast(serverUrl, "Server URL copied")}>
                    <I n="copy" />
                  </Btn>
                </span>
              </div>
            </div>
          </div>
          </Skeleton>

          <Sec title="Connected agents" meta={agents?.length ? String(agents.length) : undefined} />
          <Table
            cols={agentCols}
            rows={agents}
            rowKey={(a) => a.id}
            loading={loading}
            sample={SAMPLE_AGENTS}
            id="mcp-agents"
            label="Loading agents"
            empty={
              <>
                No agent connected yet.
                <button type="button" className="mcp-a" style={{ marginLeft: 4 }} onClick={() => setConnectOpen(true)}>
                  Connect one
                </button>
              </>
            }
            mobile={{
              icon: (a) => <AgentLogo name={a.name} />,
              primary: (a) => <span>{a.name}</span>,
              sub: [(a) => a.bucket ?? "Active bucket", (a) => (a.lastCallAt ? ago(a.lastCallAt) : "Never called")],
              act: disconnectBtn,
            }}
          />

          <Sec title="Recent calls" meta={data?.calls.length ? `Last ${data.calls.length}` : undefined} />
          <Table
            cols={callCols}
            rows={data?.calls}
            rowKey={(c) => c.id}
            loading={loading}
            sample={SAMPLE_CALLS}
            id="mcp-calls"
            label="Loading recent calls"
            empty="Nothing yet."
            mobile={{
              icon: (c) => <AgentLogo name={c.agent} />,
              primary: (c) => <span className="mono">{c.tool}</span>,
              sub: [(c) => c.agent, (c) => (c.target ? <span className="mono">{c.target}</span> : null)],
              tr: (c) => (c.ok ? <Badge sq="var(--green)">Done</Badge> : <Badge dot="var(--red)">Failed</Badge>),
              trs: (c) => callTime(c.at),
            }}
          />

          <Sec title="Tools" meta={data ? String(data.tools.length) : undefined} />
          <Table cols={toolCols} rows={data?.tools} rowKey={(t) => t.name} loading={loading} sample={SAMPLE_TOOLS} id="mcp-tools" label="Loading tools" wideAt={99} mobile={toolMobile} />

          <Sec title="Terms" />
          <div className="card">
            <ul className="tlist">
              {TERMS.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <div className="row mcp-terms-foot">
              <span className="q">
                Accepted on the sign-in screen by each person who connects an agent.
                {data?.lastTerms && ` Last: ${data.lastTerms.name}, ${shortDate(data.lastTerms.at)}.`}
              </span>
              <Link className="btn ghost sm" href={consentPreviewHref}>
                Preview
              </Link>
            </div>
          </div>
        </>
      )}

      <Modal
        open={connectOpen}
        onOpenChange={setConnectOpen}
        title="Connect an agent"
        desc="Paste the prompt in your coding agent, or add the server with its own command."
        width={620}
      >
        <AgentConnect serverUrl={serverUrl} prompt={agentPrompt} previewHref={consentPreviewHref} Link={Link} />
      </Modal>

      <Modal
        open={!!revoking}
        onOpenChange={(o) => !o && !busyRevoke && setRevoking(null)}
        title={revoking ? `Disconnect ${revoking.name}?` : "Disconnect"}
        desc="It stops working right away."
        icon={
          <span className="okmark" style={{ background: "var(--red-bg)", color: "var(--red)" }}>
            <I n="plug2" s="s" />
          </span>
        }
        foot={
          <>
            <Btn onClick={() => setRevoking(null)} disabled={busyRevoke}>
              Cancel
            </Btn>
            <Btn v="mcp-danger" loading={busyRevoke} onClick={revoke}>
              Disconnect
            </Btn>
          </>
        }
      >
        <div className="hint">
          <I n="user" s="s" />
          <span>
            {revoking && !revoking.by.me ? `${revoking.by.name} connected it. ` : ""}
            To use it again, connect it from the agent and allow it once more.
          </span>
        </div>
      </Modal>
    </SettingsPage>
  );
}

/** The prototype's .toggle, as a real switch. */
function Toggle({
  on,
  disabled,
  label,
  title,
  onChange,
}: {
  on: boolean;
  disabled?: boolean;
  label: string;
  title?: string;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      title={title}
      disabled={disabled}
      className={cx("toggle", on && "on", disabled && "dis")}
      onClick={() => onChange(!on)}
    />
  );
}
