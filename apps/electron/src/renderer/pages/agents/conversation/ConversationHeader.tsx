import type { AgentRun } from "@tesseract/protocol";
import { useRef, type ReactNode } from "react";
import { useShortcutKeys } from "../../../app/shortcuts";
import { ActionButton } from "../../../components/ActionButton";
import { ActionMenu, useActionMenu, type MenuSections } from "../../../components/ActionMenu";
import { ClaudeImage } from "../../../components/AgentLogo";
import type { ForkOrigin } from "../../../components/ForkedFrom";
import { IconButton } from "../../../components/IconButton";
import { DIFF_LABELS } from "../../../features/diff/labels";
import { CONVERSATION_LABELS, MANAGE_LABELS } from "../../../features/agents/labels";
import type { HeaderActions, ManageAction } from "./model";
import { ConversationTitle } from "./ConversationTitle";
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
  /** The chat this one was forked from; `open` is null when it is not in the list. */
  origin?: { fork: ForkOrigin; open: (() => void) | null } | null;
  stopping: boolean;
  retrying?: boolean;
  sync?: ReactNode;
  onStop(): void;
  onRetry?(): void;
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
  retrying = false,
  sync,
  onStop,
  onRetry,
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
        <ConversationTitle project={project} title={title} fork={origin?.fork} onOpenOrigin={origin?.open} />
      </div>
      <div className={styles.headerEnd}>
        {actions.stop ? (
          <ActionButton
            label={CONVERSATION_LABELS.cancel}
            icon="stop"
            variant="solid"
            tooltip={CONVERSATION_LABELS.cancelTooltip}
            shortcut={shortcut("chatStop")}
            disabled={stopping}
            onClick={onStop}
          />
        ) : null}
        {terminalId ? (
          <IconButton icon="terminal" label={CONVERSATION_LABELS.openTerminal} onClick={() => onOpenTerminal(terminalId)} />
        ) : null}
        {diff ? <IconButton icon="diff" label={DIFF_LABELS.toggle} shortcut={shortcut("chatDiff")} checked={diff.open} onClick={() => diff.setOpen(!diff.open)} /> : null}
        {shell ? (
          <ActionButton label={CONVERSATION_LABELS.openShell} icon="shell" variant="solid" tooltip={shell.tooltip} shortcut={shortcut("shellOpen")} disabled={shell.busy} onClick={shell.open} />
        ) : null}
        {cli && !terminalId ? (
          <ActionButton label={CONVERSATION_LABELS.switchToCli} mark={<ClaudeImage />} variant="solid" tooltip={cli.tooltip} disabled={cli.busy} onClick={cli.open} />
        ) : null}
        {actions.sync && sync ? <div className={styles.sync}>{sync}</div> : null}
        {actions.retry && onRetry ? <IconButton icon="refresh" label={CONVERSATION_LABELS.retryRun} disabled={retrying} onClick={onRetry} /> : null}
        {actions.archive ? <IconButton icon="archive" label={MANAGE_LABELS.archive} shortcut={shortcut("chatArchive")} onClick={() => onManage("archive")} /> : null}
        {actions.unarchive ? <IconButton icon="unarchive" label={MANAGE_LABELS.unarchive} shortcut={shortcut("chatArchive")} onClick={() => onManage("unarchive")} /> : null}
        <span ref={moreRef} className={styles.more}>
          <IconButton
            icon="more"
            label={CONVERSATION_LABELS.more}
            checked={menu.open}
            disabled={sections.length === 0}
            onClick={(event) => (menu.open ? menu.close() : menu.openBelow(event.currentTarget))}
          />
        </span>
        <ActionMenu anchor={menu.anchor} sections={sections} onClose={menu.close} ariaLabel={CONVERSATION_LABELS.more} ignoreRef={moreRef} />
      </div>
    </header>
  );
}
