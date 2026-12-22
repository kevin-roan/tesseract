import { createContext, useContext } from "react";

import { selectFollows, selectTakesDrafts, useFloatingChatStore } from "../store/floating-chat-store";
import type { FloatingHost } from "../types";

/** Which floating chat the component sits in; `null` on the app's own screens. */
export const FloatingHostContext = createContext<FloatingHost | null>(null);

export const useFloatingHost = (): FloatingHost | null => useContext(FloatingHostContext);

/** Whether a composer here takes drafts from the island: the floating chat comes before the screens under it. */
export function useTakesDrafts(): boolean {
  const host = useFloatingHost();
  const floating = useFloatingChatStore(selectTakesDrafts);
  const outside = useFloatingChatStore((state) => state.windows > 0);
  const open = useFloatingChatStore((state) => state.open);
  if (host === "window") return true;
  if (host === "app") return open && !outside;
  return !floating;
}

/** Only one view of a chat may send its queued replies when both a screen and the floating chat show it. */
export function useOwnsQueue(runId: string): boolean {
  const host = useFloatingHost();
  const followed = useFloatingChatStore(selectFollows(runId));
  const outside = useFloatingChatStore((state) => state.windows > 0);
  if (host === "window") return true;
  return host === "app" ? !outside : !followed;
}
