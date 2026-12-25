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
    /** Shows the Brain page in the main window, on one context when given. */
    openBrain(contextId?: string): void;
    /** The floating quick chat: always on top, on every workspace. Focuses it when open; `runId` shows that conversation. */
    openFloating(runId?: string): void;
    /** Minimizes the calling floating chat to a capsule, or opens it back up. */
    setFloatingCollapsed(collapsed: boolean): void;
    /** Shows a conversation next to the floating chat, or closes the preview if it shows that one already or for null. */
    previewChat(runId: string | null): void;
    /** From the preview window: the turn it shows now, and whether it holds text, files or queued replies not sent yet. */
    previewState(runId: string | null, unsent: boolean): void;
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
