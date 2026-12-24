import type { AgentRun } from "@tesseract/protocol";
import { useRef, type ReactNode } from "react";
import { useShortcutKeys } from "../../../app/shortcuts";
import { ActionButton } from "../../../components/ActionButton";
import { ActionMenu, useActionMenu, type MenuSections } from "../../../components/ActionMenu";
import { Icon } from "../../../components/Icon";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { DIFF_LABELS } from "../../../features/diff/labels";
import { CONVERSATION_LABELS, MANAGE_LABELS } from "../../../features/agents/labels";
import type { HeaderActions, ManageAction } from "./model";
import { RunStateGlyph } from "./RunStateGlyph";
import styles from "./Conversation.module.css";

interface HeaderLaunch {
  tooltip: string;
  busy: boolean;
  open(): void;
}

export interface ConversationHeaderProps {
  run: AgentRun | null;
  title: string;
  project: string;
  actions: HeaderActions;
  sections: MenuSections;
  /** The chat this one was forked from. */
  origin?: { label: string; open(): void } | null;
  stopping: boolean;
  sync?: ReactNode;
  onStop(): void;
  onOpenTerminal(terminalId: string): void;
  cli?: HeaderLaunch | null;
  shell?: HeaderLaunch | null;
  onManage(action: ManageAction): void;
  onBack?(): void;
  /** Toggles the project's uncommitted changes; null when the run has no project. */
  diff?: { open: boolean; setOpen(open: boolean): void } | null;
}

export function ConversationHeader({
  run,
  title,
  project,
  actions,
  sections,
  origin,
  stopping,
  sync,
  onStop,
  onOpenTerminal,
  cli,
  shell,
  onManage,
  onBack,
  diff,
}: ConversationHeaderProps) {
  const shortcut = useShortcutKeys();
  const menu = useActionMenu();
  const moreRef = useRef<HTMLSpanElement>(null);
  const { terminalId } = actions;
  return (
    <header className={styles.header}>
      <div className={styles.headerStart}>
        {onBack ? <IconButton icon="chevron-left" label={CONVERSATION_LABELS.back} onClick={onBack} /> : null}
        {run ? <RunStateGlyph state={run.state} /> : null}
        <Text variant="label" color="text-secondary" className={styles.headerProject} title={project} redact>
          {project}
        </Text>
        {run ? <Icon name="caret-right" color="text-tertiary" className={styles.headerCaret} /> : null}
        <Text variant="label" className={styles.headerTitle} title={title}>
          {title}
        </Text>
        {origin ? <IconButton icon="fork" label={origin.label} size={24} onClick={origin.open} /> : null}
      </div>
      <div className={styles.headerEnd}>
        {actions.stop ? (
          <ActionButton
            label={CONVERSATION_LABELS.cancel}
            icon="stop"
            variant="secondary"
            tooltip={CONVERSATION_LABELS.cancelTooltip}
            shortcut={shortcut("chatStop")}
            disabled={stopping}
            className={styles.stopButton}
            onClick={onStop}
          />
        ) : null}
        {terminalId ? (
          <IconButton icon="terminal" label={CONVERSATION_LABELS.openTerminal} onClick={() => onOpenTerminal(terminalId)} />
        ) : null}
        {diff ? <IconButton icon="diff" label={DIFF_LABELS.toggle} shortcut={shortcut("chatDiff")} checked={diff.open} onClick={() => diff.setOpen(!diff.open)} /> : null}
        {shell ? (
          <ActionButton label={CONVERSATION_LABELS.openShell} icon="terminal" variant="secondary" tooltip={shell.tooltip} shortcut={shortcut("shellOpen")} disabled={shell.busy} onClick={shell.open} />
        ) : null}
        {cli && !terminalId ? (
          <ActionButton label={CONVERSATION_LABELS.switchToCli} icon="terminal" variant="secondary" tooltip={cli.tooltip} disabled={cli.busy} onClick={cli.open} />
        ) : null}
        {actions.sync && sync ? <div className={styles.sync}>{sync}</div> : null}
        {actions.archive ? <IconButton icon="archive" label={MANAGE_LABELS.archive} shortcut={shortcut("chatArchive")} onClick={() => onManage("archive")} /> : null}
        {actions.unarchive ? <IconButton icon="unarchive" label={MANAGE_LABELS.unarchive} shortcut={shortcut("chatArchive")} onClick={() => onManage("unarchive")} /> : null}
        <span ref={moreRef} className={styles.more}>
          <IconButton
            icon="more"
            label={CONVERSATION_LABELS.more}
            checked={menu.open}
            disabled={!run || sections.length === 0}
            onClick={(event) => (menu.open ? menu.close() : menu.openBelow(event.currentTarget))}
          />
        </span>
        <ActionMenu anchor={menu.anchor} sections={sections} onClose={menu.close} ariaLabel={CONVERSATION_LABELS.more} ignoreRef={moreRef} />
      </div>
    </header>
  );
}
