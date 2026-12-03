"use client";

/**
 * "Connect an agent": the OAuth consent an MCP client opens in the browser
 * (prototype consent(), H22d to H22i). The app does the OAuth part
 * (apps/cloud/web/src/components/consent-view.tsx); this draws it.
 */
import { MARK } from "@openinary/site";
import { useEffect, useState } from "react";
import { Skeleton } from "skullet/react";

import { Avatar, Badge, Btn, cx, I, WsLogo } from "../../primitives";
import { envDot } from "../workspace/util";
import { AgentLogo } from "./agents";

export interface ConsentContext {
  workspace: string;
  role: "owner" | "admin" | "member" | "viewer";
  user: { name: string; image: string | null };
  buckets: {
    id: string;
    name: string;
    active: boolean;
    environment: { name: string; color: string } | null;
  }[];
}

export type ConsentStep = "loading" | "ask" | "allowed" | "denied" | "expired" | "error";

// Drawn under the skeleton while loading, never shown.
const SAMPLE_CONTEXT: ConsentContext = {
  workspace: "Sample workspace",
  role: "owner",
  user: { name: "Sample Person", image: null },
  buckets: [1, 2].map((i) => ({ id: `sample-${i}`, name: "sample-bucket", active: i === 1, environment: null })),
};

const ROLE = { owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer" } as const;

function Mark() {
  return (
    <span className="ficon mcp-mark">
      <svg viewBox={`0 0 ${MARK.size} ${MARK.size}`} width={22} height={22} fill="#1b1b1a" aria-label="Openinary">
        {[MARK.body, ...MARK.rays].map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </span>
  );
}

export function ConsentScreen({
  step,
  agentName,
  context,
  error,
  preview,
  termsUrl,
  settingsHref,
  homeHref,
  Link,
  onAllow,
  onDeny,
  onRetry,
}: {
  step: ConsentStep;
  agentName: string;
  context: ConsentContext | undefined;
  error?: string | null;
  /** Opened from Settings: everything shows, nothing is sent. */
  preview?: boolean;
  termsUrl: string;
  settingsHref: string;
  homeHref: string;
  Link: React.ComponentType<React.ComponentProps<"a"> & { href: string }>;
  onAllow: (bucketId: string) => Promise<void>;
  onDeny: () => Promise<void>;
  onRetry?: () => void;
}) {
  const [accepted, setAccepted] = useState(false);
  const [bucketId, setBucketId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);
  const buckets = context?.buckets ?? [];
  // The bucket open in the dashboard right now, until another is picked.
  useEffect(() => {
    if (!bucketId && buckets.length) setBucketId((buckets.find((b) => b.active) ?? buckets[0]).id);
  }, [bucketId, buckets]);
  const bucket = buckets.find((b) => b.id === bucketId);
  const name = agentName;
  const ws = context?.workspace ?? "your workspace";

  const logos = (
    <div className="mcp-logos">
      <AgentLogo name={name} size={40} />
      <span className="clink" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <Mark />
    </div>
  );
  const wrap = (children: React.ReactNode) => (
    <div className="page">
      <div className="consent mcp-consent" aria-live="polite">
        {children}
      </div>
    </div>
  );

  if (step === "allowed")
    return wrap(
      <>
        {logos}
        <p className="ok">
          <span className="pulse" />
          Connected to {ws}
        </p>
        <h1>
          {name} is connected.
          <br />
          <span>Head back to your editor.</span>
        </h1>
        <p className="lead">
          You can close this tab. {name} now works in <b style={{ fontWeight: 500 }}>{bucket?.name ?? "your bucket"}</b>.
          Disconnect it any time from Settings › AI & MCP.
        </p>
        <div className="mcp-acts">
          <Link className="btn" href={settingsHref}>
            Open AI & MCP settings
          </Link>
          <Link className="btn ghost" href={homeHref}>
            Go to Home
          </Link>
        </div>
      </>,
    );
  if (step === "denied")
    return wrap(
      <>
        <p className="eb">Connect an agent</p>
        <h1>
          Denied.
          <br />
          <span>Nothing was shared with {name}.</span>
        </h1>
        <p className="lead">You can close this tab.</p>
      </>,
    );
  if (step === "expired")
    return wrap(
      <>
        <p className="eb">Connect an agent</p>
        <h1>This request expired.</h1>
        <p className="lead">Start the connection again from your agent. It opens a fresh one in your browser.</p>
      </>,
    );
  if (step === "error")
    return wrap(
      <>
        <p className="eb">Connect an agent</p>
        <h1>Something went wrong.</h1>
        <p className="lead">{error || "This page couldn't load."}</p>
        {onRetry && (
          <div className="mcp-acts">
            <Btn onClick={onRetry}>Try again</Btn>
          </div>
        )}
      </>,
    );

  const loading = step === "loading" || !context;
  const ctx = context ?? SAMPLE_CONTEXT;
  const ctxBuckets = loading ? ctx.buckets : buckets;
  const allow = async () => {
    if (!bucketId || !accepted || preview) return;
    setBusy("allow");
    try {
      await onAllow(bucketId);
    } finally {
      setBusy(null);
    }
  };
  const deny = async () => {
    if (preview) return;
    setBusy("deny");
    try {
      await onDeny();
    } finally {
      setBusy(null);
    }
  };
  const can = (icon: string, color: string, t: string, d: string) => (
    <div className="crow">
      <span className="cic" style={{ color }}>
        <I n={icon} s="s" />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 450 }}>{t}</span>
        <span className="f"> · {d}</span>
      </div>
    </div>
  );
  const pt = (icon: string, t: React.ReactNode) => (
    <li>
      <I n={icon} s="s" />
      <span>{t}</span>
    </li>
  );

  return wrap(
    <>
      {logos}
      <p className="eb">{preview ? "Connect an agent · Preview" : "Connect an agent"}</p>
      <h1>
        {name}
        <br />
        <span>wants to connect to {loading ? "your workspace" : ws}.</span>
      </h1>
      <p className="lead">It will work in Openinary as you. It never sees your API keys.</p>

      <Skeleton loading={loading} id="mcp-consent" label="Loading your workspace">
      <div className="card mcp-ctx">
        <div className="crow" style={{ borderTop: 0 }}>
          <span className="f mcp-k">Workspace</span>
          <span className="mcp-v">
            <WsLogo name={ctx.workspace} />
            <span className="trunc">{ctx.workspace}</span>
          </span>
        </div>
        <div className="crow">
          <span className="f mcp-k">Bucket</span>
          {ctxBuckets.length ? (
            <div className="mcp-bks" role="radiogroup" aria-label="Bucket">
              {ctxBuckets.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={b.id === bucketId}
                  className={cx("chip", b.id === bucketId && "on")}
                  title={b.environment?.name}
                  onClick={() => setBucketId(b.id)}
                >
                  <span className="bdot" style={{ background: envDot(b.environment?.color) ?? "var(--ink4)" }} />
                  <span className="trunc">{b.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <span className="q">No bucket yet</span>
          )}
        </div>
        <div className="crow">
          <span className="f mcp-k">Acts as</span>
          <span className="mcp-v">
            <Avatar name={ctx.user.name} image={ctx.user.image} size={20} />
            <span className="trunc">{ctx.user.name}</span>
            <Badge>{ROLE[ctx.role]}</Badge>
          </span>
        </div>
      </div>
      </Skeleton>

      <div className="clabel">It will be able to</div>
      <div className="card">
        {can("eye", "var(--green)", "Read", "list and get files and their URLs")}
        {can("refresh", "var(--amber)", "Change", "upload, create folders, move, rename")}
        {can("trash", "var(--red)", "Delete", "files and folders, for good")}
      </div>

      <div className="clabel mcp-clabel">
        Before you allow <span className="tag amber">Experimental</span>
      </div>
      <div className="cterms">
        <ul>
          {pt("user", `It acts as you, with your role on ${bucket?.name ?? ws}.`)}
          {pt("trash", "It can delete files for good. No undo.")}
          {pt("triangle", "The MCP server is experimental. It can make mistakes.")}
          {pt("shield", `What it does is the responsibility of ${name} and of you, not of Openinary.`)}
        </ul>
        <label className={cx("cacc", accepted && "on")}>
          <input
            type="checkbox"
            className="mcp-sr"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <span className={cx("check", accepted && "on")} aria-hidden>
            {accepted && <I n="check" s="xs" />}
          </span>
          <span>
            I accept the{" "}
            <a className="mcp-a" href={termsUrl} target="_blank" rel="noreferrer">
              Openinary MCP terms
            </a>
            .
          </span>
        </label>
      </div>

      <div className="mcp-acts">
        <Btn
          v="pri"
          disabled={!accepted || !bucketId || loading || busy !== null || preview}
          loading={busy === "allow"}
          onClick={allow}
          title={preview ? "Preview only" : !accepted ? "Accept the terms first" : undefined}
        >
          <span className="trunc">{busy === "allow" ? "Connecting…" : `Allow ${name}`}</span>
        </Btn>
        <Btn disabled={busy !== null || preview} loading={busy === "deny"} onClick={deny}>
          Deny
        </Btn>
      </div>
      <p className="fine mcp-fine">
        {preview
          ? "This is what each person sees when an agent asks to connect. Nothing here is sent."
          : "Didn’t start this from your editor? Deny it: nothing is shared."}
      </p>
    </>,
  );
}
