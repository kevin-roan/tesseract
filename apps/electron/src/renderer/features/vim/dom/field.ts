import { VIM_FIELD_TYPES } from "../constants";

export type VimField = HTMLTextAreaElement | HTMLInputElement;

const HIGH_SURROGATE = /[\ud800-\udbff]$/;
const LOW_SURROGATE = /^[\udc00-\udfff]/;

export const isMultiline = (field: VimField): boolean => field instanceof HTMLTextAreaElement;

/** The text field Vim mode drives. Email and number inputs hide their caret, so they keep native keys. */
export function vimFieldOf(target: EventTarget | null): VimField | null {
  const supported = target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement && VIM_FIELD_TYPES.includes(target.type));
  if (!supported || target.readOnly || target.disabled || target.closest(".xterm")) return null;
  return target;
}

export function selectionOf(field: VimField): { start: number; end: number; backward: boolean } {
  const start = field.selectionStart ?? field.value.length;
  return { start, end: field.selectionEnd ?? start, backward: field.selectionDirection === "backward" };
}

export function selectText(field: VimField, start: number, end: number, backward = false): void {
  const current = selectionOf(field);
  if (current.start !== start || current.end !== end || (start !== end && current.backward !== backward)) {
    field.setSelectionRange(start, end, backward ? "backward" : "forward");
  }
}

function setNativeValue(field: VimField, value: string): void {
  const prototype = isMultiline(field) ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Replaces only what differs, as a native edit that reaches React's onChange and the browser's undo. */
export function editText(field: VimField, next: string): void {
  const current = field.value;
  if (current === next) return;
  const shortest = Math.min(current.length, next.length);
  let start = 0;
  while (start < shortest && current[start] === next[start]) start += 1;
  if (HIGH_SURROGATE.test(current.slice(0, start))) start -= 1;
  let tail = 0;
  while (tail < shortest - start && current[current.length - 1 - tail] === next[next.length - 1 - tail]) tail += 1;
  if (tail > 0 && LOW_SURROGATE.test(current.slice(current.length - tail))) tail -= 1;
  const inserted = next.slice(start, next.length - tail);
  selectText(field, start, current.length - tail);
  const native = document.activeElement === field && typeof document.execCommand === "function";
  if (native && document.execCommand(inserted === "" ? "delete" : "insertText", false, inserted)) return;
  setNativeValue(field, next);
}

/** Whether a completion list that opens while typing is showing. A combobox owns its list, so it does not count. */
export function hasPopup(field: VimField): boolean {
  return field.hasAttribute("aria-activedescendant") && field.getAttribute("role") !== "combobox";
}

export function sendKey(field: VimField, key: string): void {
  field.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
}
