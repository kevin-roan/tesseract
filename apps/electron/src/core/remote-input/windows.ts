import { DECIMAL_ID, VIRTUAL_SCREEN_TTL_MS } from "./constants";
import { windowsAbsolute } from "./coords";
import { keyCode, WINDOWS_EXTENDED, WINDOWS_VK } from "./keys";
import { INPUT_LABELS } from "./labels";
import { JsonHelper, rectFrom, type SpawnHelper } from "./line-process";
import type { InputAction, InputAvailability, InputBackend, Rect } from "./types";
import { WINDOWS_HELPER_SCRIPT } from "./windows-script";

export const POWERSHELL = "powershell.exe";
/** CreateProcess refuses longer command lines. */
export const WINDOWS_MAX_COMMAND_LINE = 32_767;

const MOUSE_FLAGS = {
  move: 0x0001,
  left: { down: 0x0002, up: 0x0004 },
  right: { down: 0x0008, up: 0x0010 },
  middle: { down: 0x0020, up: 0x0040 },
  wheel: 0x0800,
  horizontalWheel: 0x1000,
  virtualDesk: 0x4000,
  absolute: 0x8000,
} as const;
const WHEEL_DELTA = 120;
const KEY_EXTENDED = 0x0001;
const KEY_UP = 0x0002;

export interface WindowsDeps {
  env: NodeJS.ProcessEnv;
  spawn?: SpawnHelper;
}

function minify(script: string): string {
  return script
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

/** The script travels as `-EncodedCommand` (base64 of UTF-16LE), which leaves stdin free for the input lines. */
export function powershellArgs(script: string = WINDOWS_HELPER_SCRIPT): string[] {
  return ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(minify(script), "utf16le").toString("base64")];
}

export function windowsActions(actions: readonly InputAction[], virtualScreen: Rect): Record<string, unknown>[] {
  const mouse = (x: number, y: number, data: number, flags: number) => ({ op: "mouse", x, y, data, flags });
  return actions.flatMap((action): Record<string, unknown>[] => {
    switch (action.op) {
      case "move": {
        const point = windowsAbsolute(virtualScreen, action);
        return [mouse(point.x, point.y, 0, MOUSE_FLAGS.move | MOUSE_FLAGS.absolute | MOUSE_FLAGS.virtualDesk)];
      }
      case "button":
        return [mouse(0, 0, 0, MOUSE_FLAGS[action.button][action.down ? "down" : "up"])];
      case "scroll":
        return [
          ...(action.dy ? [mouse(0, 0, -action.dy * WHEEL_DELTA, MOUSE_FLAGS.wheel)] : []),
          ...(action.dx ? [mouse(0, 0, action.dx * WHEEL_DELTA, MOUSE_FLAGS.horizontalWheel)] : []),
        ];
      case "key":
        return [
          {
            op: "key",
            vk: keyCode(WINDOWS_VK, action.key),
            flags: (WINDOWS_EXTENDED.has(action.key) ? KEY_EXTENDED : 0) | (action.down ? 0 : KEY_UP),
          },
        ];
      case "text":
        return [{ op: "text", text: action.text }];
    }
  });
}

export class WindowsBackend implements InputBackend {
  private readonly helper: JsonHelper;
  private screen: { rect: Rect; at: number } | null = null;
  private verified = false;

  constructor(deps: WindowsDeps) {
    this.helper = new JsonHelper({ file: POWERSHELL, args: powershellArgs(), env: deps.env, spawn: deps.spawn });
  }

  /** Runs the helper once, so a machine that forbids Add-Type (Constrained Language Mode) is reported up front. */
  async probe(): Promise<InputAvailability> {
    if (this.verified) return { available: true, reason: null };
    try {
      await this.virtualScreen();
      this.verified = true;
      this.dispose();
      return { available: true, reason: null };
    } catch (error) {
      return { available: false, reason: INPUT_LABELS.helperFailed(error instanceof Error ? error.message : String(error)) };
    }
  }

  async perform(actions: readonly InputAction[]): Promise<void> {
    await this.helper.request({ op: "perform", actions: windowsActions(actions, await this.virtualScreen()) });
  }

  async bounds(nativeId: string): Promise<Rect | null> {
    if (!DECIMAL_ID.test(nativeId)) return null;
    return rectFrom((await this.helper.request({ op: "bounds", window: Number(nativeId) })).rect);
  }

  async activate(nativeId: string): Promise<void> {
    if (DECIMAL_ID.test(nativeId)) await this.helper.request({ op: "activate", window: Number(nativeId) });
  }

  dispose(): void {
    this.helper.dispose();
  }

  private async virtualScreen(): Promise<Rect> {
    if (this.screen && Date.now() - this.screen.at < VIRTUAL_SCREEN_TTL_MS) return this.screen.rect;
    const rect = rectFrom((await this.helper.request({ op: "screen" })).rect);
    if (!rect) throw new Error(INPUT_LABELS.helperExited);
    this.screen = { rect, at: Date.now() };
    return rect;
  }
}
