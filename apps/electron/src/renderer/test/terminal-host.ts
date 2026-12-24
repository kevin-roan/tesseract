import { vi } from "vitest";
import type { TerminalHost } from "../features/terminals/xterm-host";

/** A terminal that takes the keyboard like xterm does, without drawing anything. */
export function focusableTerminalHost(): TerminalHost {
  const element = document.createElement("div");
  element.className = "xterm";
  const input = document.createElement("textarea");
  element.append(input);
  let pendingFocus = false;
  return {
    element,
    mount: (parent) => {
      parent.append(element);
      if (pendingFocus) input.focus();
      pendingFocus = false;
    },
    unmount: (parent) => {
      if (element.parentElement === parent) element.remove();
    },
    refit: vi.fn(),
    focus: () => {
      if (element.isConnected) input.focus();
      else pendingFocus = true;
    },
    grid: () => ({ cols: 80, rows: 24 }),
    write: vi.fn(),
    reset: vi.fn(),
    setInputEnabled: vi.fn(),
    setScheme: vi.fn(),
    setCodeFont: vi.fn(),
    run: vi.fn(),
    hasSelection: () => false,
    mouseTracking: () => false,
    dispose: () => element.remove(),
  };
}

/** The terminal that has the keyboard. */
export const focusedTerminalId = (): string | null =>
  document.activeElement?.closest<HTMLElement>("[data-terminal-pane]")?.dataset.terminalPane ?? null;
