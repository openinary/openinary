"use client";

import { useQuery } from "@tanstack/react-query";
import { type Action, can, type Role } from "cloud-server/permissions";

import { orpc } from "@/utils/orpc";

/**
 * Which account this session acts on (its own, or a team it joined), the
 * caller's role there, and every account it can switch to. Until the first
 * answer arrives everyone is treated as the owner of their own account, which
 * is what every account was before teams.
 */
export function useAccount({ enabled = true }: { enabled?: boolean } = {}) {
  const { data } = useQuery({
    ...orpc.team.overview.queryOptions(),
    staleTime: 60_000,
    enabled,
  });
  const role: Role = data?.role ?? "owner";
  return {
    /** False until the first answer: filter nothing on it before then. */
    loaded: data !== undefined,
    teamsEnabled: data?.enabled ?? false,
    role,
    current: data?.current,
    accounts: data?.accounts ?? [],
    /** Only hides what the server would refuse: the server enforces the same `can()`. */
    can: (action: Action) => can(role, action),
  };
}
