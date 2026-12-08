"use client";

import { LogExportScreen, type WsLogDestination } from "@openinary/dashboard";
import { useOpeninary } from "@openinary/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { can } from "shared/permissions";

import { useRole } from "@/lib/auth-client";

const KEY = ["openinary", "log-destinations"];

/** Settings > Log export on a self-hosted instance: the shared screen over /log-destinations. */
export function LogExportTab() {
  const { apiBaseUrl, fetch } = useOpeninary();
  const queryClient = useQueryClient();
  const canManage = can(useRole(), "settings:manage");
  const root = apiBaseUrl.replace(/\/b\/[^/]+\/?$/, "");

  const list = useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<WsLogDestination[]> => {
      const res = await fetch(`${root}/log-destinations`);
      if (!res.ok) throw new Error("Could not load the log destinations");
      return (await res.json()).destinations;
    },
  });

  const call = async (path: string, method: string, body?: unknown) => {
    const res = await fetch(`${root}/log-destinations${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || "Something went wrong");
    return json;
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });

  return (
    <LogExportScreen
      destinations={list.data}
      loading={list.isLoading}
      error={list.isError ? "Couldn't load the log destinations." : null}
      onRetry={() => void list.refetch()}
      canManage={canManage}
      ops={{
        save: async (change, editing) => {
          await (editing ? call(`/${editing.id}`, "PATCH", change) : call("", "POST", change));
          await refresh();
        },
        setEnabled: async (d, enabled) => {
          await call(`/${d.id}`, "PATCH", { enabled });
          await refresh();
        },
        test: (d) => call(`/${d.id}/test`, "POST"),
        remove: async (d) => {
          await call(`/${d.id}`, "DELETE");
          await refresh();
        },
      }}
    />
  );
}
