import { useEffect, useState } from "react";
import { DeviceEventEmitter } from "react-native";

import { useFloatingChatStore } from "../../store/floating-chat-store";
import { WINDOW_MAIN_EVENT, WINDOW_OPEN_EVENT } from "../constants";
import type { FloatingWindowProps } from "../types";

function applyLaunch({ runId, attach }: FloatingWindowProps): void {
  if (runId) useFloatingChatStore.setState({ runId });
  if (attach) useFloatingChatStore.setState({ attach });
}

/** Follows what the window was opened with, and whether the full app is mounted next to it. */
export function useWindowLaunch({ runId, attach, mainAlive: initialMainAlive = false }: FloatingWindowProps): boolean {
  const [mainAlive, setMainAlive] = useState(initialMainAlive);

  useEffect(() => applyLaunch({ runId, attach }), [runId, attach]);

  useEffect(() => {
    const opened = DeviceEventEmitter.addListener(WINDOW_OPEN_EVENT, applyLaunch);
    const main = DeviceEventEmitter.addListener(WINDOW_MAIN_EVENT, ({ mainAlive: alive = false }: FloatingWindowProps) => setMainAlive(alive));
    return () => {
      opened.remove();
      main.remove();
    };
  }, []);

  return mainAlive;
}
