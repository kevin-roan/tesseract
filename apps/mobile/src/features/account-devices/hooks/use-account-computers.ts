import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { accountApi } from "@/features/account/api/client";
import { describeAccountError } from "@/features/account/api/errors";
import { accountKeys } from "@/features/account/api/query-keys";
import { useAccountSession } from "@/features/account/hooks/use-account-session";
import { useTailnetStatus } from "@/features/tailnet";

import { computersOf } from "../utils/computers";
import { DISCOVERY_REFETCH_MS } from "../utils/constants";
import type { ComputerSource } from "./types";

/** The account's sandboxes and computers, from the account service (self-hosted mode, ADR 0016). */
export function useAccountComputers(enabled: boolean): ComputerSource {
  const { token, account, signedIn } = useAccountSession();
  const accountId = account?.id ?? null;
  const status = useTailnetStatus();
  const running = status?.state === "running";
  const suffix = status?.magicDnsSuffix ?? null;
  const active = enabled && signedIn && token !== null && accountId !== null;

  const devices = useQuery({
    queryKey: accountKeys.devices(accountId ?? ""),
    queryFn: () => accountApi().devices(token as string),
    enabled: active,
    refetchInterval: active && running ? DISCOVERY_REFETCH_MS : false,
  });

  const computers = useMemo(() => computersOf(devices.data?.devices ?? [], suffix), [devices.data, suffix]);
  const { refetch } = devices;
  const credentials = useMemo<ComputerSource["credentials"]>(
    () => (active ? { mode: "account", token: token as string } : null),
    [active, token],
  );

  return {
    active,
    running,
    ownerId: active ? accountId : null,
    credentials,
    computers,
    loading: active && devices.isPending,
    error: devices.error ? describeAccountError(devices.error) : null,
    refresh: useCallback(() => void refetch(), [refetch]),
  };
}
