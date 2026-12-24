export type FloatingHost = "app" | "window";

export type Frame = { x: number; y: number; width: number; height: number };

export type FrameBounds = { left: number; top: number; right: number; bottom: number };

export type AccelerometerSample = { x: number; y: number; z: number };

export type ShakeState = { peaks: number[]; firedAt: number };

/** How the window goes away when it is not minimized. */
export type WindowExit = "expand" | "close";
