import { useState } from "react";
import { ConfirmDialog } from "../../../../components/ConfirmDialog";
import { ButtonRow, SettingsGroup } from "../../../../components/PreferenceRows";
import { REMOVE_LABELS as L } from "../labels";
import type { ProviderGroupProps } from "./types";

export function RemoveGroup({ provider, editor }: ProviderGroupProps) {
  const [asking, setAsking] = useState(false);
  const { builtIn, name } = provider;
  return (
    <SettingsGroup>
      <ButtonRow
        title={builtIn ? L.resetTitle : L.deleteTitle}
        subtitle={builtIn ? L.resetHint : L.deleteHint}
        label={builtIn ? L.reset : L.delete}
        variant="destructive"
        disabled={editor.saving}
        onActivate={() => setAsking(true)}
      />
      <ConfirmDialog
        open={asking}
        heading={builtIn ? L.resetHeading(name) : L.deleteHeading(name)}
        body={builtIn ? L.resetBody : L.deleteBody}
        confirmLabel={builtIn ? L.resetConfirm : L.deleteConfirm}
        cancelLabel={L.cancel}
        onConfirm={() => void editor.remove()}
        onClose={() => setAsking(false)}
      />
    </SettingsGroup>
  );
}
