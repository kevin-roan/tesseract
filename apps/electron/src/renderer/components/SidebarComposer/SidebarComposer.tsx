import { type ReactNode, type Ref, useId } from "react";
import type { ComposerVoice } from "../../features/voice";
import { VimBadge } from "../../features/vim/VimBadge";
import { cx } from "../../lib/cx";
import { AttachButton, type AttachKind, expandPastedText, type FileMentions, SendButton, type SlashCommand, SlashHints, useComposerInput, useFileDrop, useRefocusAfter } from "../Composer";
import { IconButton } from "../IconButton";
import { RecordingBar } from "../Voice";
import { ACTION_SIZE, SIDEBAR_COMPOSER_SIZE } from "./constants";
import { SIDEBAR_COMPOSER_LABELS } from "./labels";
import { canSendFromSidebar, type PickerProject } from "./model";
import { ProjectPicker } from "./ProjectPicker";
import styles from "./SidebarComposer.module.css";

export interface SidebarComposerSend {
  prompt: string;
  projectId: string | null;
}

export interface SidebarComposerProps {
  value: string;
  onChange(value: string): void;
  onSend(request: SidebarComposerSend): void;
  online: boolean;
  projects: readonly PickerProject[];
  projectId: string | null;
  onProjectChange(projectId: string | null): void;
  hasAttachments?: boolean;
  attachmentsBlocked?: boolean;
  tray?: ReactNode;
  onAttach?: (kind: AttachKind) => void;
  onDropFiles?: (files: File[]) => void;
  slashCommands?: readonly SlashCommand[];
  fileMentions?: FileMentions;
  inputRef?: Ref<HTMLTextAreaElement>;
  voice?: ComposerVoice;
  className?: string;
}

export function SidebarComposer({
  value,
  onChange,
  onSend,
  online,
  projects,
  projectId,
  onProjectChange,
  hasAttachments = false,
  attachmentsBlocked = false,
  tray,
  onAttach,
  onDropFiles,
  slashCommands,
  fileMentions,
  inputRef,
  voice,
  className,
}: SidebarComposerProps) {
  const canSend = canSendFromSidebar({ text: value, online, hasAttachments, attachmentsBlocked });
  const send = () => {
    if (!canSend) return;
    input.textareaRef.current?.focus();
    onSend({ prompt: expandPastedText(value).trim(), projectId });
  };
  const input = useComposerInput({
    value,
    onChange,
    onSubmit: send,
    minHeight: SIDEBAR_COMPOSER_SIZE.minHeight,
    maxHeight: SIDEBAR_COMPOSER_SIZE.maxHeight,
    locked: false,
    inputRef,
    slashCommands,
    fileMentions,
  });
  const hintsId = useId();
  const drop = useFileDrop(onDropFiles);
  const recording = voice?.bar ?? null;
  useRefocusAfter(recording !== null, input.textareaRef);
  const tooltip = online ? SIDEBAR_COMPOSER_LABELS.send : SIDEBAR_COMPOSER_LABELS.offline;

  return (
    <div
      className={cx(styles.composer, drop.dragging && styles.dropTarget, className)}
      data-drop-target={drop.dragging || undefined}
      {...(drop.handlers ? { onDragEnter: drop.handlers.onDragEnter, onDragOver: drop.handlers.onDragOver, onDragLeave: drop.handlers.onDragLeave, onDrop: drop.handlers.onDrop } : {})}
    >
      <SlashHints
        id={hintsId}
        open={input.hints.open}
        matches={input.hints.matches}
        label={input.hints.label}
        message={input.hints.message}
        activeIndex={input.hints.activeIndex}
        onPick={input.acceptHint}
      />
      {tray}
      {recording ? <RecordingBar {...recording} /> : null}
      <div className={styles.inputArea} hidden={recording !== null} onMouseDown={input.onAreaMouseDown}>
        <textarea
          ref={input.setTextarea}
          className={styles.input}
          value={value}
          rows={1}
          spellCheck
          aria-label={SIDEBAR_COMPOSER_LABELS.placeholder}
          aria-autocomplete={slashCommands || fileMentions ? "list" : undefined}
          aria-controls={input.hints.open ? hintsId : undefined}
          aria-activedescendant={input.hints.open ? `${hintsId}-${input.hints.activeIndex}` : undefined}
          onChange={input.onTextChange}
          onSelect={input.onSelect}
          onKeyDown={input.onKeyDown}
          onFocus={voice?.onFocus}
          onPaste={(event) => {
            drop.handlers?.onPaste(event);
            input.onPaste(event);
          }}
        />
        {value === "" ? (
          <span className={styles.placeholder} aria-hidden>
            {SIDEBAR_COMPOSER_LABELS.placeholder}
          </span>
        ) : null}
      </div>
      <div className={styles.footer} hidden={recording !== null}>
        {onAttach ? <AttachButton onAttach={onAttach} size={ACTION_SIZE} className={styles.attach} /> : null}
        <ProjectPicker projects={projects} value={projectId} onChange={onProjectChange} />
        <span className={styles.spacer} />
        <VimBadge fieldRef={input.textareaRef} />
        {voice ? <IconButton icon="microphone" label={voice.micLabel} shortcut={voice.micShortcut} size={ACTION_SIZE} disabled={voice.micDisabled} onClick={voice.onMic} /> : null}
        <span className={styles.send} title={tooltip}>
          <SendButton label={SIDEBAR_COMPOSER_LABELS.send} tooltip={tooltip} shape="compact" disabled={!canSend} onClick={send} />
        </span>
      </div>
    </div>
  );
}
