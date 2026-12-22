import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { runCommand } from "../process";
import { COMMAND_TIMEOUT_MS } from "./constants";
import { EVDEV_CODES, keyCode } from "./keys";
import { INPUT_LABELS } from "./labels";
import type { InputAction, InputAvailability, InputBackend, Rect } from "./types";
import type { RunCommand } from "./x11";

export const YDOTOOL = "ydotool";
const Y_BUTTONS = { left: 0x00, right: 0x01, middle: 0x02 } as const;
const Y_DOWN = 0x40;
const Y_UP = 0x80;

export interface WaylandDeps {
  env: NodeJS.ProcessEnv;
  uid: number;
  run?: RunCommand;
  writable?(path: string): Promise<boolean>;
}

export interface YdotoolCall {
  args: string[];
  input?: string;
}

export function ydotoolSocket(env: NodeJS.ProcessEnv, uid: number): string {
  return env.YDOTOOL_SOCKET || join(env.XDG_RUNTIME_DIR || `/run/user/${uid}`, ".ydotool_socket");
}

/** ydotool 1.x: one process per command, consecutive keys joined. Text goes through stdin with escapes off. */
export function ydotoolCalls(actions: readonly InputAction[]): YdotoolCall[] {
  const calls: YdotoolCall[] = [];
  for (const action of actions) {
    switch (action.op) {
      case "move":
        calls.push({ args: ["mousemove", "--absolute", "-x", String(Math.trunc(action.x)), "-y", String(Math.trunc(action.y))] });
        break;
      case "button":
        calls.push({ args: ["click", `0x${(Y_BUTTONS[action.button] | (action.down ? Y_DOWN : Y_UP)).toString(16).padStart(2, "0")}`] });
        break;
      case "scroll":
        calls.push({ args: ["mousemove", "--wheel", "-x", String(Math.trunc(action.dx)), "-y", String(-Math.trunc(action.dy))] });
        break;
      case "key": {
        const entry = `${keyCode(EVDEV_CODES, action.key)}:${action.down ? 1 : 0}`;
        const last = calls.at(-1);
        if (last?.args[0] === "key") last.args.push(entry);
        else calls.push({ args: ["key", "--key-delay", "2", entry] });
        break;
      }
      case "text":
        calls.push({ args: ["type", "--key-delay", "2", "-e", "0", "-f", "-"], input: action.text });
        break;
    }
  }
  return calls;
}

async function writable(path: string): Promise<boolean> {
  return access(path, constants.W_OK).then(
    () => true,
    () => false,
  );
}

export class WaylandBackend implements InputBackend {
  private readonly socket: string;

  constructor(private readonly deps: WaylandDeps) {
    this.socket = ydotoolSocket(deps.env, deps.uid);
  }

  async probe(): Promise<InputAvailability> {
    const help = await this.run(["help"]);
    if (help.code === null) return { available: false, reason: INPUT_LABELS.noYdotool };
    const ok = await (this.deps.writable ?? writable)(this.socket);
    return ok ? { available: true, reason: null } : { available: false, reason: INPUT_LABELS.noYdotoolSocket(this.socket) };
  }

  async perform(actions: readonly InputAction[]): Promise<void> {
    for (const call of ydotoolCalls(actions)) await this.call(call);
  }

  /** The smallest motion a real device can make: a pixel at most. */
  async nudge(): Promise<void> {
    await this.call({ args: ["mousemove", "-x", "1", "-y", "0"] });
  }

  /** Wayland does not tell other apps where windows are; only screens are published there. */
  bounds(): Promise<Rect | null> {
    return Promise.resolve(null);
  }

  activate(): Promise<void> {
    return Promise.resolve();
  }

  dispose(): void {
    // Each command is its own process.
  }

  private async call({ args, input }: YdotoolCall): Promise<void> {
    const result = await this.run(args, input);
    if (result.code !== 0) throw new Error(result.stderr.trim() || `ydotool ${args[0]} failed`);
  }

  private run(args: string[], input?: string) {
    return (this.deps.run ?? runCommand)(YDOTOOL, args, {
      env: { ...this.deps.env, YDOTOOL_SOCKET: this.socket },
      timeoutMs: COMMAND_TIMEOUT_MS,
      input,
    });
  }
}
