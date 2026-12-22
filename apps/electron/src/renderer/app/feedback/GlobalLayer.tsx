import { CommandPalette } from "../palette";
import { KeySequenceHints, useAccelGuardBridge, useGlobalShortcuts, useResolvedBindings, useShortcutActions, useZoomFeedback } from "../shortcuts";
import { useConnectionRecoveryToast } from "./use-connection-recovery-toast";

export function GlobalLayer() {
  useGlobalShortcuts(useResolvedBindings(), useShortcutActions());
  useZoomFeedback();
  useAccelGuardBridge();
  useConnectionRecoveryToast();
  return (
    <>
      <CommandPalette />
      <KeySequenceHints />
    </>
  );
}
