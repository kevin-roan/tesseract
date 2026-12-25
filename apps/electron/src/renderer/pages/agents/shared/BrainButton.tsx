import { useId, useRef } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { Floating, MenuItem } from "../../../components/ActionMenu";
import { IconButton, type IconButtonSize } from "../../../components/IconButton";
import { OverlayScrollbar } from "../../../components/OverlayScrollbar";
import { SearchField } from "../../../components/SearchField";
import { Spinner } from "../../../components/Spinner";
import { useScopedClient } from "../../../app/data";
import { BRAIN_ICON } from "../../../features/brain/constants";
import type { BrainDraft } from "../../../features/brain/hooks/use-brain-draft";
import { useBrainMenu, type BrainMenuModel } from "../../../features/brain/hooks/use-brain-menu";
import { BRAIN_LABELS, BRAIN_MENU_LABELS as L } from "../../../features/brain/labels";
import type { BrainChat } from "../../../features/brain/types";
import styles from "./Brain.module.css";

export interface BrainButtonProps {
  draft: BrainDraft;
  projectId: string | null;
  /** The chat being replied to; none in a composer that starts one. */
  chat?: BrainChat | null;
  size?: IconButtonSize;
  disabled?: boolean;
}

/** Picks contexts for the next message, and saves the chat as one. A chat of another computer has no Brain here. */
export function BrainButton(props: BrainButtonProps) {
  return useScopedClient() ? null : <BrainMenuButton {...props} />;
}

function BrainMenuButton({ draft, projectId, chat = null, size = 28, disabled = false }: BrainButtonProps) {
  const id = useId();
  const menu = useBrainMenu({ draft, projectId, chat });
  return (
    <>
      <IconButton
        ref={menu.triggerRef}
        icon={BRAIN_ICON}
        label={menu.usedCount > 0 ? L.buttonUsed(menu.usedCount) : L.button}
        size={size}
        dot={menu.usedCount > 0 ? "info" : null}
        checked={menu.isOpen || draft.hasItems}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={menu.isOpen}
        aria-controls={menu.isOpen ? id : undefined}
        onClick={menu.toggle}
      />
      <Floating
        open={menu.isOpen}
        anchor={menu.anchor}
        onClose={menu.close}
        role="dialog"
        id={id}
        ariaLabel={BRAIN_LABELS.heading}
        className={styles.popover}
        bodyClassName={styles.body}
        ignoreRef={menu.triggerRef}
      >
        <BrainMenu menu={menu} onToggle={draft.toggle} />
      </Floating>
    </>
  );
}

function BrainMenu({ menu, onToggle }: { menu: BrainMenuModel; onToggle: BrainDraft["toggle"] }) {
  const listRef = useRef<HTMLDivElement>(null);
  return (
    <>
      {menu.searchable ? (
        <div className={styles.search}>
          <SearchField inputRef={menu.searchRef} value={menu.query} onChange={menu.setQuery} placeholder={L.search} />
        </div>
      ) : null}
      {menu.loading ? (
        <div className={styles.message}>
          <Spinner size={16} label={L.loading} />
        </div>
      ) : menu.message !== null ? (
        <div className={styles.message} role="status">
          {menu.message}
          {menu.retry ? <ActionButton size="sm" label={BRAIN_LABELS.retry} onClick={menu.retry} /> : null}
        </div>
      ) : (
        <div className={styles.scroller}>
          <div ref={listRef} role="listbox" aria-multiselectable aria-label={L.contexts} className={styles.list}>
            {menu.sections.map((section) => (
              <div key={section.id} role="group" aria-label={section.title} className={styles.group}>
                <span className={styles.groupTitle} aria-hidden>
                  {section.title}
                </span>
                {section.entries.map(({ context, meta, redactMeta, picked, disabled }) => (
                  <MenuItem
                    key={context.id}
                    role="option"
                    checkbox
                    redact
                    label={context.title}
                    title={context.summary || undefined}
                    meta={meta}
                    redactMeta={redactMeta}
                    aria-selected={picked}
                    selected={picked}
                    disabled={disabled}
                    onClick={() => onToggle(context)}
                  />
                ))}
              </div>
            ))}
          </div>
          <OverlayScrollbar target={listRef} />
        </div>
      )}
      {menu.limit ? <span className={styles.limit}>{menu.limit}</span> : null}
      <div role="menu" aria-label={L.actions} className={styles.actions}>
        {menu.actions.map(({ id, label, icon, disabled, run }) => (
          <MenuItem key={id} icon={icon} label={label} disabled={disabled} onClick={run} />
        ))}
      </div>
    </>
  );
}
