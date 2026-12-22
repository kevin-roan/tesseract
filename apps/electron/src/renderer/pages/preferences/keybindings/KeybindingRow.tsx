import { memo } from "react";
import { cx } from "../../../lib/cx";
import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { InlineEdit } from "../../../components/InlineEdit";
import { KeyField } from "../../../components/KeyRecorder";
import { PreferenceRow } from "../../../components/PreferenceRows";
import type { RowActions, RowEditMode } from "./hooks/use-keybinding-rows";
import type { RowMenuKind } from "./hooks/use-row-menu";
import { KEYBINDINGS_LABELS as L } from "./labels";
import { conflictText } from "./model/conflict-text";
import { commandKeysError } from "./model/keys";
import type { KeybindingRow as Row } from "./model/rows";
import { whenError, whenLabel } from "./model/when";
import { RowNote } from "./RowNote";
import styles from "./Keybindings.module.css";

export interface KeybindingRowProps {
  row: Row;
  editing: RowEditMode | null;
  actions: RowActions;
  onMenu(kind: RowMenuKind, row: Row, trigger: HTMLElement): void;
}

export const KeybindingRow = memo(function KeybindingRow({ row, editing, actions, onMenu }: KeybindingRowProps) {
  const when = row.binding?.when ?? "";
  const conflict = conflictText(row.conflicts);
  return (
    <PreferenceRow
      role="group"
      aria-label={row.title}
      className={styles.row}
      title={
        <span className={styles.title}>
          {row.title}
          {row.changed ? <span className={styles.changed} role="img" aria-label={L.changed} title={L.changed} /> : null}
        </span>
      }
      subtitle={
        <span className={styles.details}>
          {row.binding && editing === "when" ? (
            <InlineEdit
              mono
              label={L.whenEdit(row.title)}
              hint={L.whenHint}
              placeholder={L.whenPlaceholder}
              initial={when}
              validate={whenError}
              onSubmit={(next) => actions.setWhen(row, next)}
              onCancel={() => actions.startEdit(row, null)}
            />
          ) : row.binding ? (
            <span className={styles.when}>
              {L.when}
              <button
                type="button"
                aria-haspopup="menu"
                aria-label={L.whenAction(row.title, whenLabel(when))}
                className={cx(styles.expression, when === "" ? styles.always : null)}
                onClick={(event) => onMenu("when", row, event.currentTarget)}
              >
                {whenLabel(when)}
                <Icon name="caret-down" size={12} />
              </button>
            </span>
          ) : null}
          {row.inactive ? <RowNote icon="info" message={L.prefixOff} /> : null}
          {conflict ? <RowNote icon="warning" tone="warning" message={conflict} /> : null}
        </span>
      }
      suffix={
        <>
          <KeyField
            label={row.title}
            value={row.binding?.keys ?? ""}
            shown={row.shown}
            emptyLabel={L.unassigned}
            actionLabel={L.record(row.title, row.shown || L.unassigned)}
            validate={(keys) => commandKeysError(row.id, keys)}
            editing={editing === "when" ? null : editing}
            onEditingChange={(mode) => actions.startEdit(row, mode)}
            onChange={(keys) => actions.setKeys(row, keys)}
          />
          {editing === null || editing === "when" ? (
            <IconButton
              icon="more"
              label={L.actions(row.title)}
              tooltip={null}
              size={24}
              aria-haspopup="menu"
              className={styles.more}
              onClick={(event) => onMenu("actions", row, event.currentTarget)}
            />
          ) : null}
        </>
      }
    />
  );
});
