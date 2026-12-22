import { Hyprland } from "../hyprland";
import type { InputAction, InputAvailability, InputBackend, Rect } from "./types";
import { WaylandBackend, type WaylandDeps } from "./wayland";
import { WtypeKeyboard, type KeyboardAction } from "./wtype";

/** Lets the workspace switch settle before the first click lands. */
const FOCUS_SETTLE_MS = 150;

export interface HyprlandBackendDeps extends WaylandDeps {
  hyprland?: Hyprland;
  settle?(): Promise<void>;
}

/**
 * Hyprland places the pointer (exact, no acceleration) and focuses windows; ydotool does buttons and
 * wheel; wtype types, or ydotool where it is not installed.
 */
export class HyprlandBackend implements InputBackend {
  private readonly ydotool: WaylandBackend;
  private readonly hyprland: Hyprland;
  private readonly wtype: WtypeKeyboard;

  constructor(private readonly deps: HyprlandBackendDeps) {
    this.ydotool = new WaylandBackend(deps);
    this.wtype = new WtypeKeyboard(deps.env, deps.run);
    this.hyprland = deps.hyprland ?? new Hyprland(deps.env, deps.run);
  }

  probe(): Promise<InputAvailability> {
    return this.ydotool.probe();
  }

  async perform(actions: readonly InputAction[]): Promise<void> {
    const wtype = await this.wtype.available();
    let keys: KeyboardAction[] = [];
    let rest: InputAction[] = [];
    const flush = async () => {
      if (keys.length > 0) await this.wtype.perform(keys);
      if (rest.length > 0) await this.ydotool.perform(rest);
      keys = [];
      rest = [];
    };
    for (const action of actions) {
      if (action.op === "move") {
        await flush();
        await this.hyprland.moveCursor(action.x, action.y);
      } else if (wtype && (action.op === "key" || action.op === "text")) {
        if (rest.length > 0) await flush();
        keys.push(action);
      } else {
        if (keys.length > 0) await flush();
        rest.push(action);
      }
    }
    await flush();
    // Hyprland sends a placed pointer's motion without the `wl_pointer.frame` that ends it, so apps sit on it until the
    // next pointer event: drags and hovers would not move. Buttons and the wheel bring that frame, a lone move needs one.
    if (actions.at(-1)?.op === "move") await this.ydotool.nudge();
  }

  async bounds(nativeId: string): Promise<Rect | null> {
    return (await this.hyprland.window(nativeId))?.rect ?? null;
  }

  async activate(nativeId: string): Promise<void> {
    const window = await this.hyprland.window(nativeId);
    // Keys go to whatever has the focus, so a window that is gone must not let them through.
    if (!window) throw new Error("the window is gone");
    await this.hyprland.focus(window.address);
    await (this.deps.settle?.() ?? new Promise<void>((resolve) => setTimeout(resolve, FOCUS_SETTLE_MS)));
  }

  dispose(): void {
    this.ydotool.dispose();
  }
}
