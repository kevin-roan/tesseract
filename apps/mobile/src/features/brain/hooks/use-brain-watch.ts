import { useEffect, useMemo } from "react";

import { showToast } from "@/components/ui/toast";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";

import { useBrainWatchStore } from "../store/watch-store";
import { BRAIN_TOAST_COPY } from "../utils/content";
import { isWriting } from "../utils/contexts";
import { useBrainNavigation } from "./use-brain-navigation";
import { useBrainContexts } from "./use-brain-queries";

/** Computers with a summary on its way. */
export function useWatchedSandboxes(): string[] {
  const watched = useBrainWatchStore((state) => state.watched);
  return useMemo(() => [...new Set(watched.map(({ sandboxId }) => sandboxId))], [watched]);
}

/** Tells how a summary asked for here ended, from the list, so a missed event only makes it later. */
export function useBrainWatch(): void {
  const nav = useBrainNavigation();
  const sandboxId = useSandboxClient().sandbox?.id;
  const watched = useBrainWatchStore((state) => state.watched);
  const settle = useBrainWatchStore((state) => state.settle);
  const { data } = useBrainContexts();

  useEffect(() => {
    if (!data || !sandboxId) return;
    for (const { contextId, kind, ...entry } of watched) {
      if (entry.sandboxId !== sandboxId) continue;
      const context = data.find(({ id }) => id === contextId);
      if (context && isWriting(context)) continue;
      settle(sandboxId, contextId);
      if (!context) continue;
      const failed = context.state === "failed" || context.error !== null;
      const reason = context.error ?? BRAIN_TOAST_COPY.noReason;
      const copy = BRAIN_TOAST_COPY;
      const message = kind === "save"
        ? failed ? copy.saveFailed(context.title, reason) : copy.saved(context.title)
        : failed ? copy.updateFailed(context.title, reason) : copy.updated(context.title);
      showToast({ message, tone: failed ? "danger" : "success", actionLabel: copy.open, onAction: () => nav.open(contextId) });
    }
  }, [data, watched, sandboxId, settle, nav]);
}
