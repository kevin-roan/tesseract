/** A screen or window of a paired computer; it stays on that computer when the app switches to another one. */
export type FloatingScreenTarget = { sandboxId: string; source: string; name: string };

/** Where the window was left; its height follows from the picture's shape. */
export type FloatingScreenFrame = { x: number; y: number; width: number };

export type ScreenCover = { kind: "loading" } | { kind: "stopped"; message: string };
