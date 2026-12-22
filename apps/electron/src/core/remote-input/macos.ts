import { DECIMAL_ID } from "./constants";
import { keyCode, MAC_KEYCODES } from "./keys";
import { INPUT_LABELS } from "./labels";
import { JsonHelper, rectFrom, type SpawnHelper } from "./line-process";
import { MAC_HELPER_SCRIPT } from "./macos-script";
import type { InputAction, InputAvailability, InputBackend, Rect } from "./types";

export const OSASCRIPT = "/usr/bin/osascript";

export interface MacDeps {
  /** `systemPreferences.isTrustedAccessibilityClient(false)`: macOS attributes the helper's events to the app. */
  trusted(): boolean;
  env: NodeJS.ProcessEnv;
  spawn?: SpawnHelper;
}

export function macActions(actions: readonly InputAction[]): Record<string, unknown>[] {
  return actions.map((action) => (action.op === "key" ? { op: "key", code: keyCode(MAC_KEYCODES, action.key), down: action.down } : { ...action }));
}

export class MacBackend implements InputBackend {
  private readonly helper: JsonHelper;

  constructor(private readonly deps: MacDeps) {
    this.helper = new JsonHelper({ file: OSASCRIPT, args: ["-l", "JavaScript", "-e", MAC_HELPER_SCRIPT], env: deps.env, spawn: deps.spawn });
  }

  probe(): Promise<InputAvailability> {
    return Promise.resolve(this.deps.trusted() ? { available: true, reason: null } : { available: false, reason: INPUT_LABELS.noAccessibility });
  }

  async perform(actions: readonly InputAction[]): Promise<void> {
    await this.helper.request({ op: "perform", actions: macActions(actions) });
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
}
