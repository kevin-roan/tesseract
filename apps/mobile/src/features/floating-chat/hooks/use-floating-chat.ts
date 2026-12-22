import { useCallback, useEffect } from "react";

import { useSettingsStore } from "@/features/settings/store/settings-store";

import { useFloatingChatStore } from "../store/floating-chat-store";
import type { FloatingHost } from "../types";

export function useFloatingChat(host: FloatingHost, onExpand: (runId: string | null) => void) {
  const runId = useFloatingChatStore((state) => state.runId);
  const select = useFloatingChatStore((state) => state.select);
  const enterWindow = useFloatingChatStore((state) => state.enterWindow);
  const incognito = useSettingsStore((state) => state.incognito);
  const toggleIncognito = useSettingsStore((state) => state.toggleIncognito);

  useEffect(() => (host === "window" ? enterWindow() : undefined), [host, enterWindow]);

  const back = useCallback(() => select(null), [select]);
  /** The chat moves to the full app, so the window returns to its composer. */
  const expand = useCallback(() => {
    onExpand(runId);
    select(null);
  }, [onExpand, runId, select]);

  return { runId, select, back, expand, incognito: { on: incognito, toggle: toggleIncognito } };
}
