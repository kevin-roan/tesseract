import { ConfirmDialog } from "../../components/ConfirmDialog";
import type { BrainCommands } from "../../features/brain/hooks/use-brain-commands";
import { BRAIN_LABELS } from "../../features/brain/labels";

const L = BRAIN_LABELS.deleteConfirm;

export function DeleteContextDialog({ deletion }: { deletion: BrainCommands["deletion"] }) {
  return (
    <ConfirmDialog
      open={deletion.open}
      heading={L.heading(deletion.title)}
      body={L.body}
      confirmLabel={L.confirm}
      cancelLabel={L.cancel}
      onConfirm={deletion.confirm}
      onClose={deletion.close}
    />
  );
}
