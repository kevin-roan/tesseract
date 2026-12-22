import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import type { RemoteDesktopAnswer, RemoteDesktopPermission, RemoteDesktopState } from "../../../../shared/contracts/remoteDesktop";
import { ipc } from "../../../lib/ipc";
import { REMOTE_DESKTOP_STATE_KEY } from "../constants";

export interface RemoteDesktopModel {
  state: RemoteDesktopState | null;
  refresh(): void;
  answer(approvalId: string, answer: RemoteDesktopAnswer): void;
  revokeControl(viewerId: string): void;
  stopSharing(): void;
  openPermission(permission: RemoteDesktopPermission): void;
}

export function useRemoteDesktop(): RemoteDesktopModel {
  const queryClient = useQueryClient();
  useEffect(() => ipc.remoteDesktop.on("state", (state) => queryClient.setQueryData(REMOTE_DESKTOP_STATE_KEY, state)), [queryClient]);
  const query = useQuery({ queryKey: REMOTE_DESKTOP_STATE_KEY, queryFn: () => ipc.remoteDesktop.state(), staleTime: Infinity, retry: false });
  const { refetch } = query;
  return {
    state: query.data ?? null,
    refresh: useCallback(() => void refetch(), [refetch]),
    answer: useCallback((id, answer) => void ipc.remoteDesktop.answer(id, answer), []),
    revokeControl: useCallback((viewerId) => void ipc.remoteDesktop.revokeControl(viewerId), []),
    stopSharing: useCallback(() => void ipc.remoteDesktop.stopSharing(), []),
    openPermission: useCallback((permission) => void ipc.remoteDesktop.openPermission(permission), []),
  };
}
