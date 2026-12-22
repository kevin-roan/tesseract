import { useEffect, useRef, type RefObject } from "react";
import { shouldSuspendShortcut } from "../../components/AccelGuard";
import { currentPlatform } from "../runtime";
import { MODAL_SELECTOR } from "./constants";
import { matchesAccelerator, parseAccelerator } from "./match";

function coveredByModal(root: HTMLElement | null): boolean {
  const modals = [...document.querySelectorAll(MODAL_SELECTOR)];
  return modals.length > 0 && !modals.at(-1)?.contains(root);
}

/** A shortcut that belongs to one part of the screen: it works while `rootRef` is mounted and no dialog covers it. */
export function useAccelerator(accelerator: string, rootRef: RefObject<HTMLElement | null>, enabled: boolean, onTrigger: () => void): void {
  const latest = useRef(onTrigger);
  useEffect(() => {
    latest.current = onTrigger;
  });
  useEffect(() => {
    if (!enabled) return;
    const parsed = parseAccelerator(accelerator, currentPlatform());
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat || shouldSuspendShortcut(event)) return;
      if (!matchesAccelerator(parsed, event) || coveredByModal(rootRef.current)) return;
      event.preventDefault();
      latest.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [accelerator, enabled, rootRef]);
}
