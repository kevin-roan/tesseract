import { AGENT_KINDS, type AgentKind } from "@tesseract/protocol";
import { useId } from "react";
import { Floating, MenuItem } from "../../../components/ActionMenu";
import { AgentLogo } from "../../../components/AgentLogo";
import { OverlayScrollbar } from "../../../components/OverlayScrollbar";
import { SearchField } from "../../../components/SearchField";
import { Tooltip } from "../../../components/Tooltip";
import { AGENT_LABELS, AGENT_MODEL_PICKER_LABELS } from "../../../features/agents/labels";
import { cx } from "../../../lib/cx";
import { MODEL_SEARCH_MIN_OPTIONS, PILL_GLYPH_SIZE } from "./constants";
import { useAgentModelPicker } from "./use-agent-model-picker";
import styles from "./AgentModelPicker.module.css";

export interface AgentModelPickerProps {
  agent: AgentKind;
  model: string;
  /** A follow-up keeps its chat's agent: only that agent's models are offered. */
  fixedAgent?: boolean;
  disabled?: boolean;
  onChange(agent: AgentKind, model: string): void;
}

export function AgentModelPicker({ agent, model, fixedAgent = false, disabled = false, onChange }: AgentModelPickerProps) {
  const listId = useId();
  const picker = useAgentModelPicker({ agent, model, onChange });
  const agents = fixedAgent ? [agent] : AGENT_KINDS;
  return (
    <>
      <Tooltip label={picker.isOpen ? null : fixedAgent ? AGENT_LABELS.fixed : AGENT_MODEL_PICKER_LABELS.picker}>
        <button
          ref={picker.triggerRef}
          type="button"
          aria-label={AGENT_MODEL_PICKER_LABELS.picker}
          aria-haspopup="dialog"
          aria-expanded={picker.isOpen}
          aria-controls={picker.isOpen ? listId : undefined}
          disabled={disabled}
          data-open={picker.isOpen || undefined}
          className={styles.trigger}
          onClick={picker.toggle}
        >
          <AgentLogo agent={agent} size={PILL_GLYPH_SIZE} />
          <span className={styles.label}>{picker.selectedLabel}</span>
        </button>
      </Tooltip>
      <Floating
        open={picker.isOpen}
        anchor={picker.anchor}
        onClose={picker.close}
        role="dialog"
        id={listId}
        ariaLabel={AGENT_MODEL_PICKER_LABELS.picker}
        className={styles.popover}
        bodyClassName={styles.body}
        ignoreRef={picker.triggerRef}
      >
        {agents.length > 1 ? (
          <div className={styles.rail} role="group" aria-label={AGENT_MODEL_PICKER_LABELS.agents}>
            {agents.map((kind) => (
              <Tooltip key={kind} label={AGENT_LABELS[kind]} placement="right">
                <button
                  type="button"
                  aria-label={AGENT_LABELS[kind]}
                  aria-pressed={kind === picker.browsing}
                  className={cx(styles.railButton, kind === picker.browsing && styles.railActive)}
                  onClick={() => picker.browse(kind)}
                >
                  <AgentLogo agent={kind} size={16} />
                </button>
              </Tooltip>
            ))}
          </div>
        ) : null}
        <div className={styles.main}>
          {picker.total >= MODEL_SEARCH_MIN_OPTIONS ? (
            <div className={styles.search}>
              <SearchField
                inputRef={picker.searchRef}
                value={picker.query}
                onChange={picker.setQuery}
                placeholder={AGENT_MODEL_PICKER_LABELS.search}
              />
            </div>
          ) : null}
          <div ref={picker.listRef} role="listbox" aria-label={AGENT_LABELS[picker.browsing]} className={styles.list}>
            {picker.options.map((option) => (
              <MenuItem
                key={option.id}
                role="option"
                aria-selected={picker.browsing === agent && option.id === model}
                label={option.label}
                selected={picker.browsing === agent && option.id === model}
                showCheck
                onClick={() => picker.pick(option.id)}
              />
            ))}
            {picker.options.length === 0 ? <p className={styles.empty}>{AGENT_MODEL_PICKER_LABELS.empty}</p> : null}
          </div>
          <OverlayScrollbar target={picker.listRef} />
        </div>
      </Floating>
    </>
  );
}
