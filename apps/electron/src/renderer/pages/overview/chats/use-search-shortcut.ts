import { useEffect, type RefObject } from "react";
import { EDITABLE_SELECTOR, MODAL_SELECTOR, SEARCH_SHORTCUT } from "./constants";

const isTyping = (target: EventTarget | null) => target instanceof Element && target.closest(EDITABLE_SELECTOR) !== null;

export function useSearchShortcut(inputRef: RefObject<HTMLInputElement | null>): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== SEARCH_SHORTCUT || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target) || document.querySelector(MODAL_SELECTOR) !== null) return;
      const input = inputRef.current;
      if (!input) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [inputRef]);
}
