import { runCommand } from "./process";

export type RunCommand = typeof runCommand;

export const HYPRCTL = "hyprctl";
const TIMEOUT_MS = 5_000;
const ADDRESS = /^0x[0-9a-f]{1,16}$/;
const STABLE_ID = /^[0-9a-f]{1,16}$/;

export interface HyprlandRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HyprlandMonitor {
  name: string;
  label: string;
  focused: boolean;
  /** Global layout coordinates, the space the pointer moves in. */
  rect: HyprlandRect;
  /** `rect` without the space bars and docks reserve. */
  workArea: HyprlandRect;
  /** Physical pixels, as captured. */
  width: number;
  height: number;
}

export interface HyprlandWindow {
  /** Stays the same for the window's lifetime; also its foreign-toplevel identifier, which `grim -T` takes. */
  stableId: string;
  address: string;
  title: string;
  appName: string | null;
  pid: number;
  rect: HyprlandRect;
}

type Json = Record<string, unknown>;

function records(text: string): Json[] {
  const value: unknown = JSON.parse(text);
  return Array.isArray(value) ? value.filter((entry): entry is Json => typeof entry === "object" && entry !== null) : [];
}

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function parseMonitors(json: string): HyprlandMonitor[] {
  return records(json).flatMap((entry) => {
    const { x, y, width, height, scale, transform } = entry;
    const name = text(entry.name);
    if (!name || entry.disabled === true || !isNumber(x) || !isNumber(y) || !isNumber(width) || !isNumber(height) || width <= 0 || height <= 0) return [];
    // Odd transforms are the 90° and 270° rotations, plain or flipped.
    const turned = isNumber(transform) && transform % 2 === 1;
    const pixels = turned ? { width: height, height: width } : { width, height };
    const factor = isNumber(scale) && scale > 0 ? scale : 1;
    const rect = { x, y, width: Math.round(pixels.width / factor), height: Math.round(pixels.height / factor) };
    const reserved: unknown[] = Array.isArray(entry.reserved) ? entry.reserved : [];
    const [left = 0, top = 0, right = 0, bottom = 0] = reserved.map((value) => (isNumber(value) ? value : 0));
    const workArea = { x: x + left, y: y + top, width: rect.width - left - right, height: rect.height - top - bottom };
    const model = text(entry.model);
    // Laptop panels often report only a hex product code.
    return [{ name, label: !model || /^0x/i.test(model) ? name : model, focused: entry.focused === true, rect, workArea, ...pixels }];
  });
}

export function parseWindows(json: string): HyprlandWindow[] {
  return records(json).flatMap((entry) => {
    const { at, size, pid } = entry;
    const [stableId, address] = [text(entry.stableId), text(entry.address)];
    if (entry.mapped !== true || entry.hidden === true || !STABLE_ID.test(stableId) || !ADDRESS.test(address)) return [];
    if (!Array.isArray(at) || !Array.isArray(size)) return [];
    const [x, y, width, height] = [...(at as unknown[]).slice(0, 2), ...(size as unknown[]).slice(0, 2)];
    if (!isNumber(x) || !isNumber(y) || !isNumber(width) || !isNumber(height) || width <= 0 || height <= 0) return [];
    const appName = text(entry.class) || null;
    return [{ stableId, address, title: text(entry.title) || appName || stableId, appName, pid: isNumber(pid) ? pid : 0, rect: { x, y, width, height } }];
  });
}

/** Hyprland's own control socket, through `hyprctl`. */
export class Hyprland {
  /** 0.57 replaced the dispatcher syntax with Lua; settled by the first call that works. */
  private syntax: "lua" | "legacy" | null = null;

  constructor(
    private readonly env: NodeJS.ProcessEnv,
    private readonly run: RunCommand = runCommand,
  ) {}

  async monitors(): Promise<HyprlandMonitor[]> {
    return parseMonitors(await this.query("monitors"));
  }

  async windows(): Promise<HyprlandWindow[]> {
    return parseWindows(await this.query("clients"));
  }

  async window(stableId: string): Promise<HyprlandWindow | null> {
    return (await this.windows()).find((entry) => entry.stableId === stableId) ?? null;
  }

  moveCursor(x: number, y: number): Promise<void> {
    const [left, top] = [Math.trunc(x), Math.trunc(y)];
    return this.dispatch([`hl.dsp.cursor.move({ x = ${left}, y = ${top} })`], ["movecursor", String(left), String(top)]);
  }

  /** Focuses a window, switching to its workspace. */
  async focus(address: string): Promise<void> {
    if (!ADDRESS.test(address)) throw new Error("not a window address");
    await this.dispatch([`hl.dsp.focus({ window = "address:${address}" })`], ["focuswindow", `address:${address}`]);
  }

  /** The border is drawn by the compositor, so a frameless window cannot drop it from its own side. */
  async removeBorder(address: string): Promise<void> {
    if (!ADDRESS.test(address)) throw new Error("not a window address");
    await this.dispatch(
      [`hl.dsp.window.set_prop({ window = "address:${address}", prop = "border_size", value = "0" })`],
      ["setprop", `address:${address}`, "border_size", "0"],
    );
  }

  /** Resizes and moves a floating window, in layout coordinates. */
  async place(address: string, rect: HyprlandRect): Promise<void> {
    if (!ADDRESS.test(address)) throw new Error("not a window address");
    const [x, y, width, height] = [rect.x, rect.y, rect.width, rect.height].map((value) => String(Math.round(value)));
    const target = `address:${address}`;
    await this.dispatch(
      [`hl.dsp.window.resize({ x = ${width}, y = ${height}, relative = false, window = "${target}" })`],
      ["resizewindowpixel", `exact ${width} ${height},${target}`],
    );
    await this.dispatch([`hl.dsp.window.move({ x = ${x}, y = ${y}, relative = false, window = "${target}" })`], ["movewindowpixel", `exact ${x} ${y},${target}`]);
  }

  /**
   * Opens this process's next window with `title` floating at `rect` (relative to its screen) without taking the focus.
   * Has to run before the window is shown. Needs the Lua syntax of 0.57.
   */
  async openAt(name: string, title: string, rect: HyprlandRect): Promise<void> {
    const [x, y, width, height] = [rect.x, rect.y, rect.width, rect.height].map((value) => Math.round(value));
    const pattern = `^${title.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}$`;
    const rule = `hl.window_rule({ name = ${JSON.stringify(name)}, match = { title = ${JSON.stringify(pattern)} }, float = true, pin = true, center = false, no_initial_focus = true, size = "${width} ${height}", move = "${x} ${y}" })`;
    const result = await this.call(["eval", rule]);
    if (result.code !== 0 || result.stdout.trim() !== "ok") throw new Error(`Hyprland refused a window rule: ${(result.stdout || result.stderr).trim().slice(0, 200)}`);
  }

  /** Corner radius of one window; null goes back to the user's own setting. */
  async setRounding(address: string, radius: number | null): Promise<void> {
    if (!ADDRESS.test(address)) throw new Error("not a window address");
    const value = radius === null ? "unset" : String(Math.round(radius));
    await this.dispatch(
      [`hl.dsp.window.set_prop({ window = "address:${address}", prop = "rounding", value = "${value}" })`],
      ["setprop", `address:${address}`, "rounding", value],
    );
  }

  private async dispatch(lua: string[], legacy: string[]): Promise<void> {
    let failure = "";
    for (const syntax of this.syntax ? [this.syntax] : (["lua", "legacy"] as const)) {
      const result = await this.call(["dispatch", ...(syntax === "lua" ? lua : legacy)]);
      if (result.code === 0 && result.stdout.trim() === "ok") {
        this.syntax = syntax;
        return;
      }
      failure ||= (result.stdout || result.stderr).trim();
    }
    throw new Error(`Hyprland refused a dispatch: ${failure.slice(0, 200)}`);
  }

  private async query(command: "monitors" | "clients"): Promise<string> {
    const result = await this.call([command, "-j"]);
    if (result.code !== 0) throw new Error(`hyprctl ${command} failed: ${result.stderr.trim()}`);
    return result.stdout;
  }

  private call(args: string[]) {
    return this.run(HYPRCTL, args, { env: this.env, timeoutMs: TIMEOUT_MS });
  }
}

export function isHyprland(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): boolean {
  return platform === "linux" && Boolean(env.HYPRLAND_INSTANCE_SIGNATURE && env.WAYLAND_DISPLAY);
}
