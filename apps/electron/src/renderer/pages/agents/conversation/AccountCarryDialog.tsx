import { useId } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { CONFIRM_WIDTH } from "../../../components/ConfirmDialog";
import { DEFAULT_SELECTOR, DialogShell } from "../../../components/DialogShell";
import { Text } from "../../../components/Text";
import { ACCOUNT_CARRY_LABELS as L } from "../../../features/agents/labels";
import type { AccountCarry } from "./use-account-carry";

/** Asks whether a chat follows the newly selected Claude account: copy it over, or keep it where it is. */
export function AccountCarryDialog({ carry }: { carry: AccountCarry }) {
  const messageId = useId();
  const { dialog, busy } = carry;
  return (
    <DialogShell
      title={dialog ? L.title(dialog.to) : ""}
      open={dialog !== null}
      onClose={carry.dismiss}
      width={CONFIRM_WIDTH}
      variant="confirm"
      role="alertdialog"
      describedBy={messageId}
      onSubmit={carry.copy}
      initialFocus={{ selector: DEFAULT_SELECTOR }}
      footerEnd={
        <>
          <ActionButton variant="flat" size="dialog" label={dialog ? L.keep(dialog.from) : ""} onClick={carry.keep} disabled={busy} />
          <ActionButton type="submit" variant="primary" size="dialog" label={L.copy} busy={busy} disabled={busy} data-dialog-default="" />
        </>
      }
    >
      <span id={messageId}>
        <Text variant="body" color="text-secondary" wrap lines={null}>
          {dialog ? L.body(dialog.from, dialog.to) : ""}
        </Text>
      </span>
    </DialogShell>
  );
}
