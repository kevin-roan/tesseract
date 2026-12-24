import type { Provider } from "@tesseract/protocol";
import { useId } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { Floating, MenuItem } from "../../../components/ActionMenu";
import { AgentLogo } from "../../../components/AgentLogo";
import { Icon } from "../../../components/Icon";
import { OverlayScrollbar } from "../../../components/OverlayScrollbar";
import { SearchField } from "../../../components/SearchField";
import { Tooltip } from "../../../components/Tooltip";
import { AGENT_MODEL_PICKER_LABELS as L } from "../../../features/agents/labels";
import { cx } from "../../../lib/cx";
import { CARET_SIZE, FAVORITES_KEY, GROUP_GLYPH_SIZE, PILL_GLYPH_SIZE } from "./constants";
import { ProviderRail } from "./ProviderRail";
import { useAgentModelPicker } from "./use-agent-model-picker";
import styles from "./AgentModelPicker.module.css";

export interface AgentModelPickerProps {
  /** The ones to choose from; a follow-up passes only its chat's. */
  providers: readonly Provider[];
  /** The chosen one; null when none is turned on. */
  provider: Provider | null;
  model: string;
  /** A follow-up keeps its chat's provider: only the model changes. */
  fixed?: boolean;
  disabled?: boolean;
  /** Opens the provider settings. */
  manage: (() => void) | null;
  onPick(provider: Provider, model: string): void;
}

export function AgentModelPicker({ providers, provider, model, fixed = false, disabled = false, manage, onPick }: AgentModelPickerProps) {
  const listId = useId();
  const picker = useAgentModelPicker({ providers, provider, model, manage, onPick });
  const { browsed } = picker;
  const problem = provider ? picker.issue : L.noneMessage;
  const tooltip = picker.triggerIssue ?? (fixed ? L.fixed : L.picker);
  return (
    <>
      <Tooltip label={picker.isOpen ? null : tooltip}>
        <button
          ref={picker.triggerRef}
          type="button"
          aria-label={L.picker}
          aria-haspopup="dialog"
          aria-expanded={picker.isOpen}
          aria-controls={picker.isOpen ? listId : undefined}
          disabled={disabled}
          data-open={picker.isOpen || undefined}
          className={cx(styles.trigger, picker.triggerIssue !== null && styles.triggerDimmed)}
          onClick={picker.toggle}
        >
          {provider ? <AgentLogo agent={provider.agent} size={PILL_GLYPH_SIZE} /> : null}
          <span className={styles.label}>{picker.triggerLabel}</span>
          <Icon name="caret-down" size={CARET_SIZE} />
        </button>
      </Tooltip>
      <Floating
        open={picker.isOpen}
        anchor={picker.anchor}
        onClose={picker.close}
        role="dialog"
        id={listId}
        ariaLabel={L.picker}
        className={styles.popover}
        bodyClassName={styles.body}
        ignoreRef={picker.triggerRef}
      >
        {!fixed && providers.length > 0 ? (
          <ProviderRail
            providers={providers}
            selected={picker.onFavorites ? FAVORITES_KEY : (browsed?.id ?? null)}
            favorites={picker.hasFavorites}
            onBrowse={picker.browse}
            onManage={picker.openSettings}
          />
        ) : null}
        <div className={styles.main}>
          {picker.searchable ? (
            <div className={styles.search}>
              <SearchField inputRef={picker.searchRef} value={picker.query} onChange={picker.setQuery} placeholder={L.search} />
            </div>
          ) : null}
          {problem !== null ? (
            <div className={styles.issue}>
              {browsed ? <strong className={styles.issueName}>{browsed.name}</strong> : null}
              <p className={styles.issueText}>{problem}</p>
              {picker.openSettings ? <ActionButton size="sm" variant="secondary" icon="settings" label={L.manage} onClick={picker.openSettings} /> : null}
            </div>
          ) : (
            <div ref={picker.listRef} role="listbox" aria-label={picker.onFavorites ? L.favorites : browsed?.name} className={styles.list}>
              {picker.groups.map((group) => (
                <div key={group.provider.id} role="group" aria-label={group.provider.name}>
                  {picker.titled ? (
                    <div className={styles.groupTitle} aria-hidden>
                      <AgentLogo agent={group.provider.agent} size={GROUP_GLYPH_SIZE} />
                      <span className={styles.label}>{group.provider.name}</span>
                    </div>
                  ) : null}
                  {group.options.map((option) => {
                    const selected = group.provider.id === provider?.id && option.id === model;
                    return (
                      <MenuItem
                        key={option.id}
                        role="option"
                        aria-selected={selected}
                        label={option.label}
                        selected={selected}
                        showCheck
                        onClick={() => picker.pick(group.provider, option.id)}
                      />
                    );
                  })}
                </div>
              ))}
              {picker.groups.length === 0 ? <p className={styles.empty}>{L.empty}</p> : null}
            </div>
          )}
          <OverlayScrollbar target={picker.listRef} />
        </div>
      </Floating>
    </>
  );
}
