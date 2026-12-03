"use client";

/**
 * Settings > Instance, self-hosted only (prototype instance()): the version
 * running and how to update it, the server's health, and the video queue.
 */
import { useState } from "react";
import { Skeleton } from "skullet/react";
import { toast } from "sonner";

import { Menu, MenuItem } from "../../overlays";
import { Badge, Btn, I, Meter, More, Sec } from "../../primitives";
import { SettingsPage } from "../account/frame";
import { Table } from "./table";
import { copyText, fmtBytes, shortDate } from "./util";

export type InstanceVersion = {
  version: string;
  latest: string | null;
  updateAvailable: boolean;
  releaseUrl: string | null;
  releasedAt: string | null;
};

export type QueueJob = {
  id: string;
  file: string;
  /** "720p", "w_640", the job's parameters in short. */
  detail: string;
  status: "pending" | "processing" | "completed" | "error" | "cancelled";
  progress: number;
  error: string | null;
  startedAt: number | null;
  completedAt: number | null;
  createdAt: number;
};

export type InstanceHealth = {
  /** Undefined while loading, false when the API didn't answer. */
  api: boolean | undefined;
  worker: { running: boolean; processing: number; max: number } | null | undefined;
  queue: { pending: number; processing: number; error: number } | null | undefined;
  disk: { total: number; used: number } | null | undefined;
};

// Drawn under the skeletons while loading, never shown.
const SAMPLE_VERSION: InstanceVersion = {
  version: "v0.10.0",
  latest: "v0.10.0",
  updateAvailable: false,
  // A release links its changelog: the sample draws that button too.
  releaseUrl: "https://github.com/openinary/openinary/releases",
  releasedAt: "2026-11-28T00:00:00Z",
};
const SAMPLE_HEALTH: InstanceHealth = {
  api: true,
  worker: { running: true, processing: 0, max: 2 },
  queue: { pending: 0, processing: 0, error: 0 },
  disk: { total: 100e9, used: 40e9 },
};
const SAMPLE_JOBS: QueueJob[] = [1, 2, 3].map((i) => ({
  id: `sample-${i}`,
  file: "sample-video-file.mp4",
  detail: "720p",
  status: "completed",
  progress: 100,
  error: null,
  startedAt: 1_764_000_000_000,
  completedAt: 1_764_000_042_000,
  createdAt: 1_764_000_000_000,
}));

const errorOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const clock = (secs: number) => {
  const s = Math.round(secs);
  const mmss = `${Math.floor((s % 3600) / 60)}:${String(s % 60).padStart(2, "0")}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mmss.padStart(5, "0")}` : mmss;
};
const hhmm = (t: number) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function JobStatus({ j }: { j: QueueJob }) {
  switch (j.status) {
    case "completed":
      return <Badge sq="var(--green)">Done</Badge>;
    case "processing":
      return <Badge dot="var(--acc)">Running{j.progress > 0 ? ` · ${Math.floor(j.progress)}%` : ""}</Badge>;
    case "error":
      return <Badge dot="var(--red)">Failed</Badge>;
    case "cancelled":
      return <Badge dot="var(--ink4)">Cancelled</Badge>;
    default:
      return <Badge dot="var(--ink4)">Queued</Badge>;
  }
}

export function InstanceScreen({
  version: loadedVersion,
  versionLoading,
  versionError,
  onCheck,
  health: loadedHealth,
  jobs,
  jobsLoading,
  jobsError,
  onRetryJobs,
  ops,
}: {
  version: InstanceVersion | undefined;
  versionLoading: boolean;
  versionError?: boolean;
  onCheck: () => Promise<InstanceVersion | undefined>;
  health: InstanceHealth;
  jobs: QueueJob[] | undefined;
  jobsLoading: boolean;
  jobsError?: string | null;
  onRetryJobs?: () => void;
  ops: { retry: (id: string) => Promise<unknown>; cancel: (id: string) => Promise<unknown> };
}) {
  const version = versionLoading ? SAMPLE_VERSION : loadedVersion;
  const healthLoading = Object.values(loadedHealth).some((v) => v === undefined);
  const health = healthLoading ? SAMPLE_HEALTH : loadedHealth;
  // A source build or the "latest" image tag: no release number to compare.
  const dev = !!version && !/^v?\d/.test(version.version);
  const [checking, setChecking] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const failed = (jobs ?? []).filter((j) => j.status === "error");
  // docker-compose.yml pins IMAGE_TAG (default latest): pulling fetches the new images.
  const cmd = "docker compose pull\ndocker compose up -d";

  const check = async () => {
    setChecking(true);
    try {
      const v = await onCheck();
      if (!v?.latest) toast.error("Couldn't reach GitHub to check for updates");
      else if (v.updateAvailable) toast.success(`Version ${v.latest} is available`);
      else if (!/^v?\d/.test(v.version)) toast.success(`The latest release is ${v.latest}`);
      else toast.success(`You're on the latest version (${v.version})`);
    } catch {
      toast.error("Couldn't check for updates");
    } finally {
      setChecking(false);
    }
  };

  const retryFailed = async () => {
    setRetrying(true);
    const results = await Promise.allSettled(failed.map((j) => ops.retry(j.id)));
    const ok = results.filter((r) => r.status === "fulfilled").length;
    setRetrying(false);
    if (ok === failed.length) toast.success(`${ok} job${ok === 1 ? "" : "s"} queued again`);
    else toast.error(`${failed.length - ok} of ${failed.length} couldn't be queued again`);
  };

  const health1 = (k: string, v: React.ReactNode) => (
    <div className="stat">
      <div className="k">{k}</div>
      <div style={{ marginTop: 10 }}>{v}</div>
    </div>
  );
  const diskP = health.disk ? Math.round((health.disk.used / health.disk.total) * 100) : 0;

  const menu = (j: QueueJob) => (
    <Menu title={j.file} trigger={<More aria-label={`${j.file} actions`} />}>
      <MenuItem icon="rotate" disabled={j.status !== "error"} onSelect={() => void ops.retry(j.id).then(() => toast.success("Queued again"), (e) => toast.error(errorOf(e, "Couldn't retry it")))}>
        Retry
      </MenuItem>
      <MenuItem
        icon="x"
        disabled={j.status !== "pending" && j.status !== "processing"}
        onSelect={() => void ops.cancel(j.id).then(() => toast.success("Cancelled"), (e) => toast.error(errorOf(e, "Couldn't cancel it")))}
      >
        Cancel
      </MenuItem>
      {j.error && (
        <MenuItem
          icon="copy"
          onSelect={async () => {
            if (await copyText(j.error!)) toast.success("Error copied");
          }}
        >
          Copy error
        </MenuItem>
      )}
    </Menu>
  );

  return (
    <SettingsPage
      title="Instance"
      acts={
        <Btn v="pri" icon="refresh" loading={checking} onClick={() => void check()}>
          Check for updates
        </Btn>
      }
    >
      <Skeleton loading={versionLoading} id="instance-version" label="Loading the version">
      <div className="card">
        <div className="hd ws-inst">
          <span className="ficon ws-upmark">
            <I n="hard" s="s" />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <b>{dev ? "Development build" : `Version ${version?.version ?? "unknown"}`}</b>
              {version?.updateAvailable && <span className="tag amber">{version.latest} available</span>}
              {version && !dev && !version.updateAvailable && version.latest && <span className="tag green">Up to date</span>}
            </div>
            <div className="q" style={{ fontSize: 12 }}>
              {versionError && !versionLoading ? (
                "Couldn't read the version"
              ) : version?.latest === null ? (
                "GitHub didn't answer: the latest release is unknown"
              ) : version?.releasedAt ? (
                `${version.updateAvailable || dev ? `${version.latest} released` : "Released"} ${shortDate(version.releasedAt)}`
              ) : null}
            </div>
          </div>
          {version?.releaseUrl && (
            <a className="btn" style={{ marginLeft: "auto" }} href={version.releaseUrl} target="_blank" rel="noreferrer">
              <I n="ext" />
              See changes
            </a>
          )}
        </div>
        {version?.updateAvailable && (
          <div className="ws-inst-up">
            <div className="q" style={{ fontSize: 12, marginBottom: 8 }}>
              From the folder with your docker-compose.yml, pull the new images and restart. Files and settings stay. With the CLI,{" "}
              <span className="mono">openinary upgrade</span> does it and shows the changelog.{" "}
              <a className="ws-link" href="https://openinary.dev/docs/quickstart#cli-commands" target="_blank" rel="noreferrer">
                How to update
              </a>
            </div>
            <div className="codefile">
              <div className="fh">
                <I n="terminal" s="s" />
                terminal
                <Btn
                  v="sm"
                  icon="copy"
                  onClick={async () => {
                    if (await copyText(cmd)) toast.success("Commands copied");
                  }}
                >
                  Copy
                </Btn>
              </div>
              <pre>{cmd}</pre>
            </div>
          </div>
        )}
      </div>
      </Skeleton>

      <Sec title="Health" />
      <Skeleton loading={healthLoading} id="instance-health" label="Loading health">
      <div className="card stats">
        {health1(
          "API",
          health.api ? <Badge dot="var(--green)">Healthy</Badge> : <Badge dot="var(--red)">Not answering</Badge>,
        )}
        {health1(
          "Video worker",
          !health.worker ? (
            <Badge dot="var(--ink4)">Unknown</Badge>
          ) : health.worker.running ? (
            <Badge dot="var(--green)">
              Running{health.worker.processing ? ` · ${health.worker.processing} of ${health.worker.max}` : ""}
            </Badge>
          ) : (
            <Badge dot="var(--amber)">Stopped</Badge>
          ),
        )}
        {health1(
          "Queue",
          !health.queue ? (
            <Badge dot="var(--ink4)">Unknown</Badge>
          ) : health.queue.error ? (
            <Badge dot="var(--amber)">{health.queue.error} failed</Badge>
          ) : health.queue.pending + health.queue.processing ? (
            <Badge dot="var(--acc)">{health.queue.pending + health.queue.processing} in progress</Badge>
          ) : (
            <Badge dot="var(--green)">Empty</Badge>
          ),
        )}
        <div className="stat">
          <div className="k">
            Disk
            <span className="f num">{health.disk ? `${diskP}%` : ""}</span>
          </div>
          {health.disk ? (
            <>
              <div style={{ marginTop: 16 }}>
                <Meter p={diskP} color={diskP >= 90 ? "var(--red)" : diskP >= 75 ? "var(--amber)" : "var(--acc)"} />
              </div>
              <div className="f num" style={{ fontSize: 11.5, marginTop: 6 }}>
                {fmtBytes(health.disk.total - health.disk.used)} free of {fmtBytes(health.disk.total)}
              </div>
            </>
          ) : (
            <div className="f" style={{ marginTop: 10, fontSize: 12 }}>
              Unknown
            </div>
          )}
        </div>
      </div>
      </Skeleton>

      <Sec
        title="Video queue"
        acts={
          <Btn icon="rotate" loading={retrying} disabled={!failed.length} onClick={() => void retryFailed()}>
            Retry failed
          </Btn>
        }
      />
      <Table
        cols={[
          {
            h: "Asset",
            w: "minmax(0,2fr)",
            cell: (j) => (
              <>
                <span className="ficon ws-thumb">
                  <I n="video" s="xs" />
                </span>
                <span className="trunc" title={j.error ?? undefined}>
                  {j.file}
                  {j.detail && <span className="f"> · {j.detail}</span>}
                </span>
              </>
            ),
          },
          { h: "Status", w: "130px", cell: (j) => <JobStatus j={j} /> },
          {
            h: "Duration",
            w: "100px",
            r: true,
            cell: (j) =>
              j.startedAt && j.completedAt ? (
                <span className="num">{clock((j.completedAt - j.startedAt) / 1000)}</span>
              ) : j.startedAt && j.status === "processing" ? (
                <span className="num q">{clock((Date.now() - j.startedAt) / 1000)}</span>
              ) : (
                <span className="f">-</span>
              ),
          },
          { h: "Started", w: "100px", r: true, cell: (j) => <span className="q num">{j.startedAt ? hhmm(j.startedAt) : "-"}</span> },
          { h: "", w: "28px", cell: menu },
        ]}
        rows={jobs}
        rowKey={(j) => j.id}
        loading={jobsLoading}
        sample={SAMPLE_JOBS}
        id="instance-jobs"
        label="Loading the video queue"
        error={jobsError}
        onRetry={onRetryJobs}
        empty="No video has been processed yet."
        wideAt={5}
        mobile={{
          icon: () => (
            <span className="ficon" style={{ width: 28, height: 28 }}>
              <I n="video" s="s" />
            </span>
          ),
          primary: (j) => <span className="trunc">{j.file}</span>,
          sub: [(j) => j.detail || null, (j) => (j.startedAt ? hhmm(j.startedAt) : null)],
          tr: (j) => <JobStatus j={j} />,
          trs: (j) => (j.startedAt && j.completedAt ? clock((j.completedAt - j.startedAt) / 1000) : null),
          act: menu,
        }}
      />
    </SettingsPage>
  );
}
