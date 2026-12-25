import type { HostDeviceKind } from "@/features/host-shell/types";

/** A screen or window, emulator or simulator of a paired computer; it stays on that computer when the app switches to another one. */
export type FloatingScreenTarget = {
  sandboxId: string;
  /** Set for an emulator or simulator, whose `source` is its serial (empty for the default one). */
  device?: HostDeviceKind;
  source: string;
  name: string;
  /** Whether the session asks for control when it starts. */
  control: boolean;
};

/** Where the window was left; its height follows from the picture's shape. */
export type FloatingScreenFrame = { x: number; y: number; width: number };

export type ScreenCover = { kind: "loading" } | { kind: "stopped"; message: string };
