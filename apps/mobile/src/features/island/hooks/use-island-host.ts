import { useCallback, useMemo } from "react";
import { router, usePathname, type Href } from "expo-router";

import { useDeviceShake } from "@/features/floating-chat/hooks/use-device-shake";
import { useOverlayService } from "@/features/floating-chat/hooks/use-overlay-service";
import { useFloatingChatStore } from "@/features/floating-chat/store/floating-chat-store";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSettingsStore } from "@/features/settings/store/settings-store";

import { useIslandStore } from "../store/island-store";
import { capsuleTitle } from "../utils/format";
import { useIslandActions } from "./use-island-actions";
import { useIslandState } from "./use-island-state";
import { useLiveActivity } from "./use-live-activity";

/** The chat button with live work on it, and the floating chat it opens into. */
export function useIslandHost() {
  const state = useIslandState();
  const placement = useSettingsStore((store) => store.islandPlacement);
  const dock = useSettingsStore((store) => store.islandDock);
  const setDock = useSettingsStore((store) => store.setIslandDock);
  const liveActivity = useSettingsStore((store) => store.liveActivity);
  const shakeToChat = useSettingsStore((store) => store.shakeToChat);
  useLiveActivity(state, liveActivity);
  useIslandActions();
  const nav = useSandboxNavigation();
  const pathname = usePathname();

  const open = useFloatingChatStore((store) => store.open);
  const mounted = useFloatingChatStore((store) => store.mounted);
  const show = useFloatingChatStore((store) => store.show);
  const toggle = useFloatingChatStore((store) => store.toggle);
  const minimize = useFloatingChatStore((store) => store.minimize);
  const close = useFloatingChatStore((store) => store.close);
  const outside = useFloatingChatStore((store) => store.windows > 0);
  useOverlayService();
  useDeviceShake(toggle, shakeToChat && !outside);

  const sharedCount = useIslandStore((store) => store.sharedItems.length);
  const hasDraft = useIslandStore((store) => store.pendingDraft !== null);
  const immersive = useIslandStore((store) => store.immersive);
  const concealed = useIslandStore((store) => store.captureOpen || store.attachOpen);

  const expand = useCallback(
    (runId: string | null) => {
      minimize();
      if (!runId) router.navigate("/" as Href);
      else if (pathname !== `/sandbox/agent/${runId}`) nav.agentRun(runId);
    },
    [minimize, nav, pathname],
  );
  const title = useMemo(
    () => capsuleTitle(state.runs.length, state.commands.length, sharedCount, hasDraft),
    [state.runs.length, state.commands.length, sharedCount, hasDraft],
  );

  return {
    state,
    title,
    sharedCount,
    hasDraft,
    concealed,
    button: { visible: (placement !== "hidden" || sharedCount > 0 || hasDraft) && !concealed && !immersive, dock, moveTo: setDock, open: show },
    window: { open, mounted, minimize, expand, close },
  };
}
