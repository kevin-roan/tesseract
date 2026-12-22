import { runCommand } from "../process";
import { COMMAND_TIMEOUT_MS, DECIMAL_ID } from "./constants";
import { keyCode, X_KEYSYMS } from "./keys";
import { INPUT_LABELS } from "./labels";
import { LineProcess, type SpawnHelper } from "./line-process";
import type { InputAction, InputAvailability, InputBackend, Rect } from "./types";

export const XDOTOOL = "xdotool";
const X_BUTTONS = { left: 1, middle: 2, right: 3 } as const;
const X_WHEEL = { up: 4, down: 5, left: 6, right: 7 } as const;
const SYNC_COMMAND = "getmouselocation";

export type RunCommand = typeof runCommand;

export interface X11Deps {
  env: NodeJS.ProcessEnv;
  run?: RunCommand;
  spawn?: SpawnHelper;
}

function wheel(count: number, button: number): string[] {
  return count > 0 ? [`click --repeat ${count} --delay 0 ${button}`] : [];
}

/**
 * Script lines for `xdotool -` (it runs each line as it reads it). Only numbers and names from our own tables end up
 * here: a script line is split on spaces and xdotool has an `exec` command, so viewer text never goes through it.
 */
export function xdotoolLines(action: Exclude<InputAction, { op: "text" }>): string[] {
  switch (action.op) {
    case "move":
      return [`mousemove ${Math.trunc(action.x)} ${Math.trunc(action.y)}`];
    case "button":
      return [`${action.down ? "mousedown" : "mouseup"} ${X_BUTTONS[action.button]}`];
    case "scroll":
      return [
        ...wheel(Math.trunc(Math.abs(action.dy)), action.dy > 0 ? X_WHEEL.down : X_WHEEL.up),
        ...wheel(Math.trunc(Math.abs(action.dx)), action.dx > 0 ? X_WHEEL.right : X_WHEEL.left),
      ];
    case "key":
      return [`${action.down ? "keydown" : "keyup"} ${keyCode(X_KEYSYMS, action.key)}`];
  }
}

/** argv for typing viewer text: one argument after `--`, never a shell or a script line. */
export function xdotoolTypeArgs(text: string): string[] {
  return ["type", "--clearmodifiers", "--delay", "0", "--", text];
}

export function parseGeometry(stdout: string): Rect | null {
  const value = (name: string) => {
    const match = new RegExp(`^${name}=(-?\\d+)$`, "m").exec(stdout);
    return match ? Number(match[1]) : null;
  };
  const [x, y, width, height] = [value("X"), value("Y"), value("WIDTH"), value("HEIGHT")];
  if (x === null || y === null || !width || !height) return null;
  return { x, y, width, height };
}

export class X11Backend implements InputBackend {
  private readonly run: RunCommand;
  private readonly script: LineProcess;
  private syncs: (() => void)[] = [];

  constructor(private readonly deps: X11Deps) {
    this.run = deps.run ?? runCommand;
    this.script = new LineProcess({
      file: XDOTOOL,
      args: ["-"],
      env: deps.env,
      spawn: deps.spawn,
      onLine: () => this.syncs.shift()?.(),
      onExit: () => this.flushSyncs(),
    });
  }

  async probe(): Promise<InputAvailability> {
    if (!this.deps.env.DISPLAY) return { available: false, reason: INPUT_LABELS.noDisplay };
    const result = await this.command(["version"]);
    return result.code === 0 ? { available: true, reason: null } : { available: false, reason: INPUT_LABELS.noXdotool };
  }

  async perform(actions: readonly InputAction[]): Promise<void> {
    for (const action of actions) {
      if (action.op === "text") {
        await this.sync();
        await this.command(xdotoolTypeArgs(action.text));
      } else {
        for (const line of xdotoolLines(action)) this.script.write(line);
      }
    }
    await this.sync();
  }

  async bounds(nativeId: string): Promise<Rect | null> {
    if (!DECIMAL_ID.test(nativeId)) return null;
    const result = await this.command(["getwindowgeometry", "--shell", nativeId]);
    return result.code === 0 ? parseGeometry(result.stdout) : null;
  }

  async activate(nativeId: string): Promise<void> {
    if (DECIMAL_ID.test(nativeId)) await this.command(["windowactivate", nativeId]);
  }

  dispose(): void {
    this.script.stop();
    this.flushSyncs();
  }

  private command(args: string[]) {
    return this.run(XDOTOOL, args, { env: this.deps.env, timeoutMs: COMMAND_TIMEOUT_MS });
  }

  /** Resolves once xdotool ran everything written so far: it answers a location query in order. */
  private sync(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.script.stop();
        this.flushSyncs();
      }, COMMAND_TIMEOUT_MS);
      timer.unref?.();
      this.syncs.push(() => {
        clearTimeout(timer);
        resolve();
      });
      this.script.write(SYNC_COMMAND);
    });
  }

  private flushSyncs(): void {
    const waiting = this.syncs;
    this.syncs = [];
    waiting.forEach((done) => done());
  }
}
