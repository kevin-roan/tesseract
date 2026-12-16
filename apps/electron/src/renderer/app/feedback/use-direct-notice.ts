import { useCallback } from "react";
import { showToast } from "../../components/Toast";
import { describeError, useConnectionActions, useConnectionState } from "../connection";
import { FEEDBACK_LABELS } from "./labels";

export function useDirectNotice() {
  const sandboxId = useConnectionState((state) => state.directNotice);
  const { switchTo, dismissDirectNotice } = useConnectionActions();
  const switchBack = useCallback(() => {
    if (!sandboxId) return;
    switchTo(sandboxId).catch((error: unknown) => showToast(FEEDBACK_LABELS.switchBackFailed(describeError(error))));
  }, [sandboxId, switchTo]);
  const dismiss = useCallback(() => void dismissDirectNotice().catch(() => undefined), [dismissDirectNotice]);
  return { visible: sandboxId !== null, switchBack, dismiss };
}
