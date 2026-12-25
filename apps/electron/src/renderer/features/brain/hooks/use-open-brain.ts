import { useCallback } from "react";
import { describeError } from "../../../app/connection";
import { useNavigateTo } from "../../../app/navigation";
import { runtime } from "../../../app/runtime";
import { showToast } from "../../../components/Toast";
import { ipc } from "../../../lib/ipc";
import { BRAIN_TOASTS } from "../labels";

/** Opens the Brain, or one context in it; windows without pages show it in the main window. */
export function useOpenBrain(): (contextId?: string) => void {
  const navigateTo = useNavigateTo();
  return useCallback(
    (contextId) => {
      if (runtime.windowKind === "main" || runtime.windowKind === "snapshot") {
        navigateTo("brain", undefined, contextId);
        return;
      }
      ipc.window.openBrain(contextId).catch((error: unknown) => showToast(BRAIN_TOASTS.failed(describeError(error)), { tone: "danger" }));
    },
    [navigateTo],
  );
}
