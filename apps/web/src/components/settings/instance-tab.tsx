"use client";

import { InstanceScreen, type InstanceVersion, type QueueJob } from "@openinary/dashboard";
import { useOpeninary } from "@openinary/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";

// As stored by the queue, see packages/core/src/utils/video/queue-store.ts.
type VideoJob = {
  id: string;
  file_path: string;
  params_json: string;
  status: QueueJob["status"];
  progress: number;
  error: string | null;
  created_at: number;
  started_at: number | null;
  completed_at: number | null;
};

/** "720p", "w_640": the job's parameters, short. */
function detailOf(json: string): string {
  try {
    const p = JSON.parse(json) as Record<string, unknown>;
    if (typeof p.height === "number") return `${p.height}p`;
    return Object.entries(p)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => `${k}_${String(v)}`)
      .join(",");
  } catch {
    return "";
  }
}

const VERSION_KEY = ["openinary", "version"];

/** Settings > Instance: /api/version (the web app), /health, /queue on the API. */
export function InstanceTab() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const queryClient = useQueryClient();
  const root = apiBaseUrl.replace(/\/b\/[^/]+\/?$/, "");
  const get = async <T,>(path: string): Promise<T> => {
    const res = await fetch(`${root}${path}`);
    if (!res.ok) throw new Error(`${path} answered ${res.status}`);
    return res.json();
  };

  const version = useQuery({
    queryKey: VERSION_KEY,
    queryFn: async (): Promise<InstanceVersion> => (await window.fetch("/api/version")).json(),
    staleTime: 3_600_000,
  });
  const api = useQuery({ queryKey: ["openinary", "health"], queryFn: () => get("/health"), retry: false, refetchInterval: 30_000 });
  const worker = useQuery({
    queryKey: ["openinary", "worker-stats"],
    queryFn: () => get<{ isRunning: boolean; processingCount: number; maxConcurrent: number }>("/queue/worker/stats"),
    refetchInterval: 10_000,
  });
  const stats = useQuery({
    queryKey: ["openinary", "queue-stats"],
    queryFn: () => get<{ pending: number; processing: number; error: number }>("/queue/stats"),
    refetchInterval: 10_000,
  });
  const disk = useQuery({
    queryKey: ["openinary", "disk"],
    queryFn: () => get<{ total: number | null; used: number | null }>("/health/disk"),
    refetchInterval: 60_000,
  });
  const jobs = useQuery({
    queryKey: ["openinary", "queue-jobs", root],
    queryFn: () => get<{ jobs: VideoJob[] }>("/queue/jobs?limit=50"),
    refetchInterval: (q) => (q.state.data?.jobs.some((j) => j.status === "pending" || j.status === "processing") ? 2_000 : 10_000),
  });

  const post = async (path: string) => {
    const res = await fetch(`${root}${path}`, { method: "POST" });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error || "Something went wrong");
    await Promise.all([jobs.refetch(), stats.refetch()]);
  };

  return (
    <InstanceScreen
      version={version.data}
      versionLoading={version.isLoading}
      versionError={version.isError}
      onCheck={async () => {
        const v = (await (await window.fetch("/api/version?fresh")).json()) as InstanceVersion;
        queryClient.setQueryData(VERSION_KEY, v);
        return v;
      }}
      health={{
        api: api.isLoading ? undefined : api.isSuccess,
        worker: worker.isLoading
          ? undefined
          : worker.data
            ? { running: worker.data.isRunning, processing: worker.data.processingCount, max: worker.data.maxConcurrent }
            : null,
        queue: stats.isLoading ? undefined : (stats.data ?? null),
        disk: disk.isLoading
          ? undefined
          : disk.data?.total && disk.data.used != null
            ? { total: disk.data.total, used: disk.data.used }
            : null,
      }}
      jobs={jobs.data?.jobs.map((j) => ({
        id: j.id,
        file: j.file_path,
        detail: detailOf(j.params_json),
        status: j.status,
        progress: j.progress,
        error: j.error,
        startedAt: j.started_at,
        completedAt: j.completed_at,
        createdAt: j.created_at,
      }))}
      jobsLoading={jobs.isLoading}
      jobsError={jobs.isError ? "Couldn't load the video queue." : null}
      onRetryJobs={() => void jobs.refetch()}
      ops={{
        retry: (id) => post(`/queue/jobs/${id}/retry`),
        cancel: (id) => post(`/queue/jobs/${id}/cancel`),
      }}
    />
  );
}
