import { useCallback, useMemo } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ownPeers, useTailnetStatus } from "@/features/tailnet";

import { probePeers } from "../api/probe";
import { computerKeys } from "../api/query-keys";
import { computersFromProbes, tailnetOwnerId } from "../utils/computers";
import { DISCOVERY_REFETCH_MS } from "../utils/constants";
import type { ComputerSource } from "./types";

const EMPTY: never[] = [];
const TAILNET_CREDENTIALS = { mode: "tailnet" } as const;

/** The user's computers on their own tailnet (ADR 0017): same-owner peers whose controller ports answer. */
export function useTailnetComputers(enabled: boolean): ComputerSource {
  const status = useTailnetStatus();
  const running = status?.state === "running";
  const loginName = running ? (status?.selfUser?.loginName ?? null) : null;
  const ownerId = loginName ? tailnetOwnerId(loginName) : null;
  const active = enabled && ownerId !== null;
  const peers = useMemo(() => ownPeers(status), [status]);
  const suffix = status?.magicDnsSuffix ?? null;
  const signature = useMemo(
    () =>
      peers
        .map((peer) => `${peer.id}@${peer.dnsName ?? peer.ips[0] ?? ""}`)
        .sort()
        .join(","),
    [peers],
  );

  const probes = useQuery({
    queryKey: computerKeys.tailnet(ownerId ?? "", `${suffix ?? ""}|${signature}`),
    queryFn: () => probePeers(peers, { suffix }),
    enabled: active,
    placeholderData: keepPreviousData,
    refetchInterval: active ? DISCOVERY_REFETCH_MS : false,
  });

  const computers = useMemo(() => (probes.data ? computersFromProbes(probes.data) : EMPTY), [probes.data]);
  const { refetch } = probes;

  return {
    active,
    running,
    ownerId: active ? ownerId : null,
    credentials: active ? TAILNET_CREDENTIALS : null,
    computers,
    loading: active && probes.isPending,
    error: null,
    refresh: useCallback(() => void refetch(), [refetch]),
  };
}
