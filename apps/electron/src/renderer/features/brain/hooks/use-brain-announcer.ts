import type { BrainContext } from "@tesseract/protocol";
import { useCallback } from "react";
import { showToast } from "../../../components/Toast";
import { useBrainActivity } from "../activity-store";
import { BRAIN_TOASTS } from "../labels";
import { workOutcome } from "../model";
import { useOpenBrain } from "./use-open-brain";

/** Says how a summary this window asked for turned out, once. */
export function useBrainAnnouncer(): (context: BrainContext) => void {
  const open = useOpenBrain();
  return useCallback(
    (context) => {
      const { awaited, settle } = useBrainActivity.getState();
      const work = awaited[context.id];
      const outcome = work ? workOutcome(context, work) : null;
      if (!outcome) return;
      settle(context.id);
      showToast(outcome.message, { tone: outcome.tone, action: { label: BRAIN_TOASTS.open, run: () => open(context.id) } });
    },
    [open],
  );
}
