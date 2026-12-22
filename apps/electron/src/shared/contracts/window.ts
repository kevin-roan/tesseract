import type { DefineContract } from "../ipc-types";
import type { DeviceWindowKind, DeviceWindowSize } from "../device-window";
import type { OnboardingStepId } from "../routes";

export interface WindowState {
  maximized: boolean;
  fullscreen: boolean;
  focused: boolean;
  visible: boolean;
  /** The floating chat is minimized to its capsule. */
  collapsed: boolean;
  zoom: number;
  systemDark: boolean;
}

export type ZoomDirection = -1 | 0 | 1;

export type WindowContract = DefineContract<{
  methods: {
    state(): WindowState;
    minimize(): void;
    toggleMaximize(): WindowState;
    close(): void;
    setFullscreen(on: boolean): WindowState;
    zoom(direction: ZoomDirection): number;
    openOnboarding(step?: OnboardingStepId): void;
    openMain(): void;
    openDevice(kind: DeviceWindowKind): void;
    /** A window with just this conversation; focuses it when already open. */
    openChat(runId: string): void;
    /** Shows this conversation in the main window (opened and focused when needed). */
    openInMain(runId: string): void;
    /** The floating quick chat: always on top, on every workspace. Focuses it when open; `runId` shows that conversation. */
    openFloating(runId?: string): void;
    /** Minimizes the calling floating chat to a capsule, or opens it back up. */
    setFloatingCollapsed(collapsed: boolean): void;
    /** Shows a conversation, read-only, in the free space next to the calling floating chat; null lets it close. */
    previewChat(runId: string | null): void;
    /** Keeps the calling preview open while the pointer is in it. */
    holdPreview(held: boolean): void;
    fitDevice(size: DeviceWindowSize): void;
    saveDeviceScreenshot(png: string): string;
    setAccelGuard(active: boolean): void;
  };
  events: {
    state: WindowState;
    /** The conversation the preview window should show. */
    preview: string | null;
  };
}>;
