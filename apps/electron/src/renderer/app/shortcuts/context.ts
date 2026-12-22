import { useEffect } from "react";
import type { KeyContext, KeyContextValues } from "./when";

type PublishedContext = Extract<KeyContext, "chatOpen" | "terminalOpen">;

const published = new Map<PublishedContext, number>();

/** Turns a `when` context on while the component is mounted and `active`. */
export function useKeyContext(context: PublishedContext, active = true): void {
  useEffect(() => {
    if (!active) return;
    published.set(context, (published.get(context) ?? 0) + 1);
    return () => {
      published.set(context, (published.get(context) ?? 1) - 1);
    };
  }, [context, active]);
}

const TEXT_FIELD = 'textarea, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="color"], [type="file"])';

export function keyContextValues(): KeyContextValues {
  const element = document.activeElement as HTMLElement | null;
  const terminalFocus = Boolean(element?.closest(".xterm"));
  return {
    terminalFocus,
    textFocus: !terminalFocus && Boolean(element?.matches(TEXT_FIELD)),
    vimNormal: element?.dataset?.vimMode === "normal" && !element.dataset.vimPending,
    chatOpen: (published.get("chatOpen") ?? 0) > 0,
    terminalOpen: (published.get("terminalOpen") ?? 0) > 0,
  };
}
