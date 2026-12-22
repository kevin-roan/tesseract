import { type ChangeEvent, type ClipboardEvent, type KeyboardEvent, type MouseEvent, type Ref, type RefObject, type SyntheticEvent, useCallback, useLayoutEffect, useRef } from "react";
import { editText, selectText } from "../../features/vim/dom/field";
import { type FileMentions, isSubmitKey, type SlashCommand } from "./model";
import { deletePastedToken, pasteCollapsed, type TextEdit } from "./pasted-text";
import { assignRef } from "./refs";
import { useAutoGrow } from "./use-auto-grow";
import { type ComposerHints, useComposerHints } from "./use-composer-hints";

export interface ComposerInputOptions {
  value: string;
  onChange(value: string): void;
  onSubmit(): void;
  minHeight: number;
  maxHeight: number;
  locked: boolean;
  inputRef?: Ref<HTMLTextAreaElement>;
  slashCommands?: readonly SlashCommand[];
  fileMentions?: FileMentions;
}

export interface ComposerInput {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  setTextarea(node: HTMLTextAreaElement | null): void;
  hints: ComposerHints;
  onTextChange(event: ChangeEvent<HTMLTextAreaElement>): void;
  onSelect(event: SyntheticEvent<HTMLTextAreaElement>): void;
  onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void;
  onPaste(event: ClipboardEvent<HTMLTextAreaElement>): void;
  onAreaMouseDown(event: MouseEvent<HTMLElement>): void;
  acceptHint(index: number): void;
}

export function useComposerInput({
  value,
  onChange,
  onSubmit,
  minHeight,
  maxHeight,
  locked,
  inputRef,
  slashCommands,
  fileMentions,
}: ComposerInputOptions): ComposerInput {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const hints = useComposerHints(value, locked ? undefined : slashCommands, locked ? undefined : fileMentions);
  useAutoGrow(textareaRef, value, minHeight, maxHeight);

  const setTextarea = useCallback(
    (node: HTMLTextAreaElement | null) => {
      textareaRef.current = node;
      assignRef(inputRef, node);
    },
    [inputRef],
  );

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    textareaRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value]);

  const acceptHint = (index: number) => {
    const completed = hints.accept(index);
    if (completed === null) return;
    pendingCaret.current = completed.caret;
    onChange(completed.text);
    textareaRef.current?.focus();
  };

  const onTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    hints.typed(event.target.value, event.target.selectionStart);
    onChange(event.target.value);
  };

  const onSelect = (event: SyntheticEvent<HTMLTextAreaElement>) => hints.caretMoved(event.currentTarget.selectionStart);

  const applyEdit = (field: HTMLTextAreaElement, edit: TextEdit) => {
    pendingCaret.current = edit.caret;
    editText(field, edit.text);
    selectText(field, edit.caret, edit.caret);
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (locked || event.defaultPrevented) return;
    const field = event.currentTarget;
    const edit = pasteCollapsed(field.value, field.selectionStart, field.selectionEnd, event.clipboardData.getData("text/plain"));
    if (!edit) return;
    event.preventDefault();
    applyEdit(field, edit);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const native = event.nativeEvent;
    if (hints.open && !native.isComposing) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        hints.move(event.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
        event.preventDefault();
        acceptHint(hints.activeIndex);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        hints.dismiss();
        return;
      }
    }
    const field = event.currentTarget;
    if (!locked && !native.isComposing && !event.metaKey && field.selectionStart === field.selectionEnd) {
      const edit = deletePastedToken(field.value, field.selectionStart, event.key);
      if (edit) {
        event.preventDefault();
        applyEdit(field, edit);
        return;
      }
    }
    if (isSubmitKey({ key: event.key, shiftKey: event.shiftKey, isComposing: native.isComposing, keyCode: native.keyCode })) {
      event.preventDefault();
      onSubmit();
    }
  };

  const onAreaMouseDown = (event: MouseEvent<HTMLElement>) => {
    const textarea = textareaRef.current;
    if (!textarea || locked || event.target === textarea) return;
    event.preventDefault();
    textarea.focus();
  };

  return { textareaRef, setTextarea, hints, onTextChange, onSelect, onKeyDown, onPaste, onAreaMouseDown, acceptHint };
}
