import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";

import type { HeaderAction } from "@/components/ui/header";
import { useQrScanner } from "@/features/sandbox/hooks/use-qr-scanner";
import { draftFromSearchParams } from "@/features/sandbox/utils/pairing";
import type { PairingDraft } from "@/features/sandbox/types";
import { confirm } from "@/lib/confirm";

import { useHostStore } from "../store/host-store";
import type { HostScreenMode } from "../types";
import { HOST_ACTIONS, HOST_SCREEN, UNPAIR_CONFIRM } from "../utils/content";
import { HOST_DESKTOP_NEXT, screenTargetFrom } from "../utils/devices";
import { describeHostError, hostIssueFor } from "../utils/errors";
import { useHostAndroid } from "./use-host-android";
import { useHostClient } from "./use-host-client";
import { useHostDeviceKind } from "./use-host-device-kind";
import { useHostIos } from "./use-host-ios";
import { useHostNavigation } from "./use-host-navigation";
import { useHostPairing } from "./use-host-pairing";
import { useHostTerminals } from "./use-host-terminals";
import { useHostWorkspaceSync } from "./use-host-workspace-sync";

type LinkParams = { url?: string; token?: string; name?: string; next?: string; serial?: string };

function screenMode(hydrated: boolean, paired: boolean, repairing: boolean): HostScreenMode {
  if (!hydrated) return "loading";
  if (!paired || repairing) return "setup";
  return "paired";
}

export function useHostScreen() {
  useHostWorkspaceSync();
  const nav = useHostNavigation();
  const params = useLocalSearchParams<LinkParams>();
  const [initial] = useState<PairingDraft | null>(() => draftFromSearchParams(params));
  const [repairing, setRepairing] = useState(Boolean(initial?.token));
  const { host, hydrated, client } = useHostClient();
  const unpairHost = useHostStore((state) => state.unpair);

  const stopRepairing = useCallback(() => setRepairing(false), []);
  const pairing = useHostPairing(initial, stopRepairing);
  const scanner = useQrScanner(pairing.onCode, pairing.status === "validating");

  const mode = screenMode(hydrated, client !== null, repairing);
  const shells = useHostTerminals();
  const android = useHostAndroid(mode === "paired");
  const ios = useHostIos(mode === "paired");
  const devices = useHostDeviceKind(android.status, ios.supported ? ios.status : undefined);
  const next = useRef(screenTargetFrom(params.next, params.serial));
  const nextDesktop = useRef(params.next === HOST_DESKTOP_NEXT);
  const issue = hostIssueFor(shells.terminals.error);

  const unpair = useCallback(async () => {
    if (!(await confirm(UNPAIR_CONFIRM))) return;
    await unpairHost();
    setRepairing(false);
  }, [unpairHost]);

  const { replaceWithScreen, replaceWithDesktop } = nav;
  useEffect(() => {
    if (mode === "paired" && nextDesktop.current) {
      nextDesktop.current = false;
      replaceWithDesktop();
      return;
    }
    const target = next.current;
    if (mode !== "paired" || !target) return;
    next.current = null;
    replaceWithScreen(target);
  }, [mode, replaceWithScreen, replaceWithDesktop]);

  const { mutate: createShell } = shells.create;
  const newShell = useCallback(() => createShell(undefined, { onSuccess: (terminal) => nav.terminal(terminal.id) }), [createShell, nav]);

  const headerActions = useMemo<HeaderAction[]>(
    () => (mode === "paired" ? [{ ...HOST_ACTIONS.unpair, onPress: () => void unpair() }] : []),
    [mode, unpair],
  );

  const subtitle = mode === "setup" ? HOST_SCREEN.setupSubtitle : host?.name;
  const shellError = shells.create.error ?? shells.close.error ?? shells.terminals.error;

  return {
    nav,
    mode,
    host,
    subtitle,
    headerActions,
    fromLink: Boolean(initial?.token) && repairing,
    pairing,
    scanner,
    issue,
    repair: () => setRepairing(true),
    android,
    ios,
    devices,
    shells: {
      list: shells.terminals.data ?? [],
      loading: shells.terminals.isLoading,
      error: shellError ? describeHostError(shellError) : null,
      creating: shells.create.isPending,
      closingId: shells.close.isPending ? shells.close.variables : null,
      open: nav.terminal,
      create: newShell,
      close: (id: string) => shells.close.mutate(id),
      refresh: () => void shells.terminals.refetch(),
    },
  };
}
