import { useCallback, type KeyboardEvent } from "react";
import { ROW_NAV_STEP, ROW_SELECTOR } from "./constants";

export function useRowNavigation() {
  return useCallback((event: KeyboardEvent<HTMLElement>) => {
    const step = ROW_NAV_STEP[event.key];
    if (!step) return;
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(ROW_SELECTOR));
    const current = rows.findIndex((row) => row === document.activeElement || row.contains(document.activeElement));
    if (current < 0) return;
    const next = rows[current + step];
    event.preventDefault();
    next?.focus();
  }, []);
}
