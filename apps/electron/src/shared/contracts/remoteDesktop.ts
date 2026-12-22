import type { DesktopCapabilities, DesktopCodec, DesktopPolicy, DesktopSourceKind } from "@tesseract/protocol";
import type { DefineContract } from "../ipc-types";
import type { Platform } from "../runtime";

/**
 * `idle`: the host shell is not running on this computer, so no phone can reach the screens. `replaced`: another
 * Tesseract app on this computer took over the sharing.
 */
export type RemoteDesktopConnection = "idle" | "connecting" | "connected" | "replaced";

export interface RemoteDesktopViewer {
  viewerId: string;
  deviceName: string;
  address: string | null;
  sourceName: string;
  control: boolean;
}

export type RemoteDesktopApprovalKind = "view" | "control";

export interface RemoteDesktopApproval {
  id: string;
  /** `control`: the device already views and asks to control as well. */
  kind: RemoteDesktopApprovalKind;
  deviceName: string;
  address: string | null;
  sourceName: string;
  sourceKind: DesktopSourceKind;
  /** The answer may grant control too. */
  control: boolean;
  expiresAt: number;
}

export type RemoteDesktopAnswer = "view" | "control" | "deny";
export type RemoteDesktopPermission = "screen" | "accessibility";

export interface RemoteDesktopState {
  policy: DesktopPolicy;
  connection: RemoteDesktopConnection;
  platform: Platform;
  displayServer: "x11" | "wayland" | null;
  capabilities: DesktopCapabilities;
  viewers: RemoteDesktopViewer[];
  approvals: RemoteDesktopApproval[];
}

export interface CaptureStart {
  streamId: number;
  /** The id Chromium captures, which differs from the published source on Wayland. */
  captureId: string;
  /** The main process grabs the pictures and sends them as `image` commands (Hyprland). */
  pushed?: boolean;
  codec: DesktopCodec;
  maxSize: number;
  maxFps: number;
  bitRate: number;
}

/** Main → capture window only (sent to that window, not broadcast). */
export type CaptureCommand =
  | ({ type: "start" } & CaptureStart)
  | { type: "stop"; streamId: number }
  /** A JPEG for a `pushed` stream. */
  | { type: "image"; streamId: number; data: Uint8Array }
  | { type: "key-frame"; streamId: number }
  | { type: "tune"; streamId: number; bitRate: number; maxFps: number };

export interface CaptureSize {
  width: number;
  height: number;
  /** Size of the source before scaling. */
  sourceWidth: number;
  sourceHeight: number;
}

export type RemoteDesktopContract = DefineContract<{
  methods: {
    state(): RemoteDesktopState;
    answer(approvalId: string, answer: RemoteDesktopAnswer): void;
    /** Approval window only: the height of its content in CSS pixels. */
    approvalResized(height: number): void;
    revokeControl(viewerId: string): void;
    stopSharing(): void;
    /** macOS: registers the app for the permission and opens its System Settings pane. */
    openPermission(permission: RemoteDesktopPermission): void;
    /** Capture window only: it listens for commands and can encode these codecs. */
    captureReady(codecs: DesktopCodec[]): void;
    captureStarted(streamId: number, size: CaptureSize): void;
    captureEnded(streamId: number, reason: "source-gone" | "error", message: string | null): void;
    /** One encoded frame. Answers true while the connection is congested, so the window skips captured frames. */
    captureFrame(streamId: number, keyFrame: boolean, data: Uint8Array): boolean;
  };
  events: {
    state: RemoteDesktopState;
    capture: CaptureCommand;
  };
}>;
