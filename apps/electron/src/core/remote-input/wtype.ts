import { runCommand } from "../process";
import { COMMAND_TIMEOUT_MS } from "./constants";
import { keyCode, X_KEYSYMS } from "./keys";
import type { InputAction } from "./types";
import type { RunCommand } from "./x11";

export const WTYPE = "wtype";
const MODIFIERS: Partial<Record<string, string>> = { ctrl: "ctrl", alt: "alt", shift: "shift", meta: "logo" };

export type KeyboardAction = Extract<InputAction, { op: "key" | "text" }>;

export interface WtypeCall {
  args: string[];
  input?: string;
}

/** Consecutive keys share a process, because wtype lets go of everything when it exits. Text goes through stdin. */
export function wtypeCalls(actions: readonly KeyboardAction[]): WtypeCall[] {
  const calls: WtypeCall[] = [];
  let keys: string[] | null = null;
  for (const action of actions) {
    if (action.op === "text") {
      keys = null;
      calls.push({ args: ["-"], input: action.text });
      continue;
    }
    if (!keys) calls.push({ args: (keys = []) });
    const modifier = MODIFIERS[action.key];
    if (modifier) keys.push(action.down ? "-M" : "-m", modifier);
    else keys.push(action.down ? "-P" : "-p", keyCode(X_KEYSYMS, action.key));
  }
  return calls;
}

/**
 * Types through the compositor's virtual keyboard: any character on any layout, and out of reach of key remappers
 * such as keyd, which also remap ydotool's device (a swapped Shift would toggle Caps Lock).
 */
export class WtypeKeyboard {
  private found: boolean | null = null;

  constructor(
    private readonly env: NodeJS.ProcessEnv,
    private readonly run: RunCommand = runCommand,
  ) {}

  async available(): Promise<boolean> {
    // Without arguments it only prints its usage; a missing program has no exit code.
    if (!this.found) this.found = (await this.run(WTYPE, [], { env: this.env, timeoutMs: COMMAND_TIMEOUT_MS })).code !== null;
    return this.found;
  }

  async perform(actions: readonly KeyboardAction[]): Promise<void> {
    for (const { args, input } of wtypeCalls(actions)) {
      const result = await this.run(WTYPE, args, { env: this.env, timeoutMs: COMMAND_TIMEOUT_MS, input });
      if (result.code !== 0) throw new Error(result.stderr.trim() || "wtype failed");
    }
  }
}
