import { useEffect, useRef } from "react";
import { SHORTCUT_ORDER, type ShortcutId } from "./constants";

/** Return `false` to leave the command to the next handler. */
export type KeyCommandHandler = () => void | boolean;
export type KeyCommandHandlers = Partial<Record<ShortcutId, KeyCommandHandler>>;

const stack: (() => KeyCommandHandlers)[] = [];

export function registerKeyCommands(handlers: () => KeyCommandHandlers): () => void {
  stack.push(handlers);
  return () => {
    const at = stack.lastIndexOf(handlers);
    if (at !== -1) stack.splice(at, 1);
  };
}

/** Runs the newest handler that takes the command. */
export function runKeyCommand(id: ShortcutId): boolean {
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const handler = stack[index]!()[id];
    if (handler && handler() !== false) return true;
  }
  return false;
}

/** Lets a part of the screen handle commands while it is mounted and `enabled`. */
export function useKeyCommands(handlers: KeyCommandHandlers, enabled = true): void {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => (enabled ? registerKeyCommands(() => latest.current) : undefined), [enabled]);
}

export const isShortcutId = (value: string): value is ShortcutId => (SHORTCUT_ORDER as readonly string[]).includes(value);
