import { type ReactNode, type Ref, useId } from "react";
import type { ComposerVoice } from "../../features/voice";
import { VimBadge } from "../../features/vim/VimBadge";
import { cx } from "../../lib/cx";
import { IconButton } from "../IconButton";
import { NeedsMeChip, type NeedsMeToggle } from "../NeedsMe";
import { ScrollRow } from "../ScrollRow";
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

export type ComposerPropertiesLayout = "inline" | "stacked" | "scroll";

export interface ComposerProps {
  value: string;
  onChange(value: string): void;
  onSubmit(text: string): void;
  placeholder: string;
  sendLabel: string;
  sendTooltip?: string;
  sendDisabled?: boolean;
  hint?: string;
  minHeight?: number;
  maxHeight?: number;
  large?: boolean;
  compact?: boolean;
  propertiesLayout?: ComposerPropertiesLayout;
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
  /** "Needs me" chip above the input, for a chat the user wants to check later. */
  needsMe?: NeedsMeToggle | null;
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
  sendTooltip,
  sendDisabled = false,
  hint = "",
  large = false,
  compact = false,
  propertiesLayout = large ? "stacked" : "inline",
  minHeight = large ? COMPOSER_SIZE.largeMinHeight : compact ? COMPOSER_SIZE.compactMinHeight : COMPOSER_SIZE.minHeight,
  maxHeight = large ? COMPOSER_SIZE.largeMaxHeight : compact ? COMPOSER_SIZE.compactMaxHeight : COMPOSER_SIZE.maxHeight,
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
  needsMe,
  sendTo,
  className,
}: ComposerProps) {
  const isLocked = locked !== null && locked !== "";
  const canSubmit = !sendDisabled && canSubmitComposer({ text: value, hasAttachments, busy, locked: isLocked, attachmentsBlocked });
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
  const actionSize = large ? ATTACH_BUTTON_SIZE.large : compact ? ATTACH_BUTTON_SIZE.compact : ATTACH_BUTTON_SIZE.standard;
  useRefocusAfter(recording !== null, input.textareaRef);

  return (
    <div
      className={cx(styles.composer, large && styles.large, compact && styles.compact, isLocked && styles.locked, drop.dragging && styles.dropTarget, className)}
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
      <NeedsMeChip toggle={needsMe} typing={value.trim() !== ""} />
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
      {properties && propertiesLayout === "stacked" ? (
        <div className={styles.properties} hidden={recording !== null}>
          {properties}
        </div>
      ) : null}
      {properties && propertiesLayout === "scroll" ? (
        <ScrollRow className={styles.scrollProperties} hidden={recording !== null}>
          {properties}
        </ScrollRow>
      ) : null}
      <div className={styles.bar} hidden={recording !== null}>
        <div className={styles.accessories}>
          {accessories}
        </div>
        {properties && propertiesLayout === "inline" ? <div className={styles.tools}>{properties}</div> : null}
        <span className={cx(styles.hint, isLocked && styles.hintLocked)} aria-live="polite">
          {isLocked ? locked : hint}
        </span>
        {clear ? (
          <IconButton
            icon="clear"
            label={clear.label}
            shortcut={clear.shortcut}
            size={actionSize}
            disabled={clear.disabled}
            onClick={clear.onClear}
            className={styles.action}
          />
        ) : null}
        {onAttach ? (
          <AttachButton onAttach={onAttach} size={actionSize} disabled={isLocked} />
        ) : null}
        {voice ? (
          <IconButton
            icon="microphone"
            label={voice.micLabel}
            shortcut={voice.micShortcut}
            size={actionSize}
            disabled={isLocked || voice.micDisabled}
            onClick={voice.onMic}
            className={styles.action}
          />
        ) : null}
        {sendTo ? (
          <IconButton
            icon="external"
            label={sendTo.label}
            size={actionSize}
            disabled={!canSubmit}
            onClick={() => submitWith(sendTo.onSend)}
            className={styles.action}
          />
        ) : null}
        <SendButton
          label={sendLabel}
          tooltip={sendTooltip}
          shape={large ? "pill" : compact ? "compact" : "round"}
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
