import type { DesktopButton, DesktopKey } from "@tesseract/protocol";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

/** Where a viewer's normalised coordinates land: a screen's rectangle, or a window looked up when it is used. */
export type InputTarget = { kind: "screen"; rect: Rect } | { kind: "window"; nativeId: string };

/** Coordinates are absolute, in the platform's own space (X11 and Windows: physical pixels; macOS: points). */
export type InputAction =
  | { op: "move"; x: number; y: number }
  /** `count` is the click's place in a multi-click. */
  | { op: "button"; button: DesktopButton; down: boolean; x: number; y: number; count: number }
  /** Whole wheel notches; positive `dy` scrolls content down, positive `dx` right. */
  | { op: "scroll"; dx: number; dy: number }
  | { op: "key"; key: DesktopKey; down: boolean }
  | { op: "text"; text: string };

export interface InputAvailability {
  available: boolean;
  reason: string | null;
}

export interface InputBackend {
  probe(): Promise<InputAvailability>;
  perform(actions: readonly InputAction[]): Promise<void>;
  /** Current bounds of a native window, or null when it is gone. */
  bounds(nativeId: string): Promise<Rect | null>;
  /** Brings a native window to the front. */
  activate(nativeId: string): Promise<void>;
  /** Stops the helper process; the next call starts it again. */
  dispose(): void;
}
