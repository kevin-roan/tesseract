import { type ReactNode, type Ref, useId } from "react";
import type { ComposerVoice } from "../../features/voice";
import { VimBadge } from "../../features/vim/VimBadge";
import { cx } from "../../lib/cx";
import { IconButton } from "../IconButton";
import { RecordingBar } from "../Voice";
import { AttachButton } from "./AttachButton";
import { ATTACH_BUTTON_SIZE, COMPOSER_SIZE } from "./constants";
import { type AttachKind, canSubmitComposer, type FileMentions, type SlashCommand, type SlashHintsPlacement } from "./model";
import { expandPastedText } from "./pasted-text";
import { SendButton } from "./SendButton";
import { SlashHints } from "./SlashHints";
import { useComposerInput } from "./use-composer-input";
import { useFileDrop } from "./use-file-drop";
import { useRefocusAfter } from "./use-refocus-after";
import styles from "./Composer.module.css";

export interface ComposerClear {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  onClear(): void;
}

export interface ComposerSendTo {
  label: string;
  onSend(text: string): void;
}

export interface ComposerProps {
  value: string;
  onChange(value: string): void;
  onSubmit(text: string): void;
  placeholder: string;
  sendLabel: string;
  hint?: string;
  minHeight?: number;
  maxHeight?: number;
  large?: boolean;
  busy?: boolean;
  onStop?: () => void;
  stopLabel?: string;
  locked?: string | null;
  hasAttachments?: boolean;
  attachmentsBlocked?: boolean;
  tray?: ReactNode;
  properties?: ReactNode;
  accessories?: ReactNode;
  onAttach?: (kind: AttachKind) => void;
  onDropFiles?: (files: File[]) => void;
  slashCommands?: readonly SlashCommand[];
  fileMentions?: FileMentions;
  slashPlacement?: SlashHintsPlacement;
  inputRef?: Ref<HTMLTextAreaElement>;
  autoFocus?: boolean;
  /** Mic button, recording bar and Alt+Space dictation into this composer. */
  voice?: ComposerVoice;
  /** Clear button before the attach button. */
  clear?: ComposerClear;
  /** Second send action before the send button. */
  sendTo?: ComposerSendTo;
  className?: string;
}

export function Composer({
  value,
  onChange,
  onSubmit,
  placeholder,
  sendLabel,
  hint = "",
  large = false,
  minHeight = large ? COMPOSER_SIZE.largeMinHeight : COMPOSER_SIZE.minHeight,
  maxHeight = large ? COMPOSER_SIZE.largeMaxHeight : COMPOSER_SIZE.maxHeight,
  busy = false,
  onStop,
  stopLabel,
  locked = null,
  hasAttachments = false,
  attachmentsBlocked = false,
  tray,
  properties,
  accessories,
  onAttach,
  onDropFiles,
  slashCommands,
  fileMentions,
  slashPlacement,
  inputRef,
  autoFocus,
  voice,
  clear,
  sendTo,
  className,
}: ComposerProps) {
  const isLocked = locked !== null && locked !== "";
  const canSubmit = canSubmitComposer({ text: value, hasAttachments, busy, locked: isLocked, attachmentsBlocked });
  const submitWith = (send: (text: string) => void) => {
    if (!canSubmit) return;
    input.textareaRef.current?.focus();
    send(expandPastedText(value).trim());
  };
  const submit = () => submitWith(onSubmit);
  const input = useComposerInput({ value, onChange, onSubmit: submit, minHeight, maxHeight, locked: isLocked, inputRef, slashCommands, fileMentions });
  const drop = useFileDrop(onDropFiles, isLocked);
  const hintsId = useId();
  const stoppable = onStop !== undefined && (busy || (value.trim() === "" && !hasAttachments));
  const recording = voice?.bar ?? null;
  useRefocusAfter(recording !== null, input.textareaRef);

  return (
    <div
      className={cx(styles.composer, large && styles.large, isLocked && styles.locked, drop.dragging && styles.dropTarget, className)}
      data-composer=""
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
        placement={slashPlacement}
        onPick={input.acceptHint}
      />
      {tray}
      {recording ? <RecordingBar {...recording} /> : null}
      <div className={styles.inputArea} hidden={recording !== null} onMouseDown={input.onAreaMouseDown}>
        <div className={styles.field}>
          <textarea
            ref={input.setTextarea}
            className={styles.input}
            value={value}
            rows={1}
            readOnly={isLocked}
            autoFocus={autoFocus}
            spellCheck
            aria-label={placeholder}
            aria-autocomplete={slashCommands || fileMentions ? "list" : undefined}
            aria-controls={input.hints.open ? hintsId : undefined}
            aria-activedescendant={input.hints.open ? `${hintsId}-${input.hints.activeIndex}` : undefined}
            onChange={input.onTextChange}
            onSelect={input.onSelect}
            onKeyDown={input.onKeyDown}
            onFocus={voice?.onFocus}
            data-voice-field={voice ? "" : undefined}
            onPaste={(event) => {
              drop.handlers?.onPaste(event);
              input.onPaste(event);
            }}
          />
          {value === "" ? (
            <span className={styles.placeholder} aria-hidden>
              {placeholder}
            </span>
          ) : null}
        </div>
        <VimBadge fieldRef={input.textareaRef} className={styles.mode} />
      </div>
      {properties && large ? <div className={styles.properties}>{properties}</div> : null}
      <div className={styles.bar} hidden={recording !== null}>
        <div className={styles.accessories}>
          {accessories}
        </div>
        {properties && !large ? <div className={styles.tools}>{properties}</div> : null}
        <span className={cx(styles.hint, isLocked && styles.hintLocked)} aria-live="polite">
          {isLocked ? locked : hint}
        </span>
        {clear ? (
          <IconButton
            icon="clear"
            label={clear.label}
            shortcut={clear.shortcut}
            size={large ? 32 : 28}
            disabled={clear.disabled}
            onClick={clear.onClear}
            className={styles.action}
          />
        ) : null}
        {onAttach ? (
          <AttachButton onAttach={onAttach} size={large ? ATTACH_BUTTON_SIZE.large : ATTACH_BUTTON_SIZE.standard} disabled={isLocked} />
        ) : null}
        {voice ? (
          <IconButton
            icon="microphone"
            label={voice.micLabel}
            shortcut={voice.micShortcut}
            size={large ? 32 : 28}
            disabled={isLocked || voice.micDisabled}
            onClick={voice.onMic}
            className={styles.action}
          />
        ) : null}
        {sendTo ? (
          <IconButton
            icon="external"
            label={sendTo.label}
            size={large ? 32 : 28}
            disabled={!canSubmit}
            onClick={() => submitWith(sendTo.onSend)}
            className={styles.action}
          />
        ) : null}
        <SendButton
          label={sendLabel}
          shape={large ? "pill" : "round"}
          busy={busy}
          stopping={stoppable}
          stopLabel={stopLabel ?? sendLabel}
          disabled={stoppable ? false : !canSubmit}
          onClick={stoppable ? onStop : submit}
        />
      </div>
    </div>
  );
}
