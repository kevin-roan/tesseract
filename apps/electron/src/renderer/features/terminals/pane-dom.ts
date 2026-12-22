import { MAIN_FOCUS_SELECTORS, MAIN_PANE_ID, TERMINAL_PANE_SELECTOR } from "./constants";
import type { PaneRect } from "./pane-geometry";

function rectOf(id: string, element: HTMLElement): PaneRect {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { id, left, top, right, bottom };
}

/** The terminal inside `root` that has the keyboard. */
export function focusedTerminal(root: HTMLElement | null): string | null {
  const pane = document.activeElement?.closest<HTMLElement>(TERMINAL_PANE_SELECTOR);
  return pane && root?.contains(pane) ? (pane.dataset.terminalPane ?? null) : null;
}

export function paneRects(root: HTMLElement | null, main: HTMLElement | null, ids: readonly string[]): PaneRect[] {
  const panes = [...(root?.querySelectorAll<HTMLElement>(TERMINAL_PANE_SELECTOR) ?? [])].flatMap((pane) => {
    const id = pane.dataset.terminalPane;
    return id && ids.includes(id) ? [rectOf(id, pane)] : [];
  });
  return main ? [rectOf(MAIN_PANE_ID, main), ...panes] : panes;
}

export function focusMainPane(main: HTMLElement | null): void {
  if (!main) return;
  for (const selector of MAIN_FOCUS_SELECTORS) {
    const target = main.querySelector<HTMLElement>(selector);
    if (!target) continue;
    target.focus();
    return;
  }
  main.tabIndex = -1;
  main.focus();
}

/** Nothing outside `root` holds the keyboard, so it can be placed without taking it from someone. */
export function ownsKeyboard(root: HTMLElement | null): boolean {
  const active = document.activeElement;
  return !active || active === document.body || Boolean(root?.contains(active));
}
