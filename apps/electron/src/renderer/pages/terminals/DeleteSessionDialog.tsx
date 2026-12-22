import { useRef } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { CONFIRM_LABELS } from "../../features/terminals/labels";
import type { CloseTarget } from "../../features/terminals/types";

export interface DeleteSessionDialogProps {
  target: CloseTarget | null;
  onConfirm(ids: readonly string[]): void;
  onClose(): void;
}

export function DeleteSessionDialog({ target, onConfirm, onClose }: DeleteSessionDialogProps) {
  const last = useRef(target);
  if (target) last.current = target;
  const shown = target ?? last.current;
  if (!shown) return null;
  return (
    <ConfirmDialog
      open={target !== null}
      heading={shown.title === null ? CONFIRM_LABELS.headingMany : CONFIRM_LABELS.heading}
      body={shown.title === null ? CONFIRM_LABELS.bodyMany(shown.ids.length) : CONFIRM_LABELS.body(shown.title)}
      confirmLabel={CONFIRM_LABELS.confirm}
      cancelLabel={CONFIRM_LABELS.cancel}
      destructive
      onConfirm={() => {
        onClose();
        onConfirm(shown.ids);
      }}
      onClose={onClose}
    />
  );
}
