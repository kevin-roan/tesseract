import { VIM_MODE_ATTRIBUTE, VIM_PENDING_ATTRIBUTE } from "../constants";
import type { VimMode } from "../types";

export function markField(field: Element, mode: VimMode, pending: string): void {
  field.setAttribute(VIM_MODE_ATTRIBUTE, mode);
  if (pending) field.setAttribute(VIM_PENDING_ATTRIBUTE, pending);
  else field.removeAttribute(VIM_PENDING_ATTRIBUTE);
}

export function unmarkField(field: Element): void {
  field.removeAttribute(VIM_MODE_ATTRIBUTE);
  field.removeAttribute(VIM_PENDING_ATTRIBUTE);
}

/** Whether plain keys type text in the field: always, unless Vim mode took it out of insert mode. */
export function typesText(target: EventTarget | null): boolean {
  const mode = target instanceof Element ? target.getAttribute(VIM_MODE_ATTRIBUTE) : null;
  return mode === null || mode === "insert";
}

/** Whether Escape still has something to leave in the field before it may close what is around it. */
export function vimClaimsEscape(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const mode = target.getAttribute(VIM_MODE_ATTRIBUTE);
  return mode !== null && (mode !== "normal" || target.hasAttribute(VIM_PENDING_ATTRIBUTE));
}
