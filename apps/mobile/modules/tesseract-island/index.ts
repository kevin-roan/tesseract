import { NativeModule, requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";

import type {
  CapturedImage,
  CropRect,
  IslandAction,
  IslandActionResult,
  IslandEvents,
  IslandPushToken,
  IslandState,
  OverlayOptions,
  RecognizedText,
  ScreenCaptureSource,
  SharedItem,
  WidgetSnapshot,
} from "./src/types";

export * from "./src/types";

declare class TesseractIslandNative extends NativeModule<IslandEvents> {
  isLiveActivitySupported(): boolean;
  /** Starts (or replaces) the Live Activity / ongoing notification and returns its id. */
  startActivity(state: IslandState): Promise<string | null>;
  updateActivity(state: IslandState): Promise<void>;
  endActivity(): Promise<void>;
  currentActivityId(): string | null;
  /** Actions queued while the app was not running (LiveActivityIntent, notification tap). */
  drainActions(): Promise<IslandAction[]>;
  /** Snapshot of the app's own window (`app`), or of the whole screen where the platform allows it (`screen`, Android MediaProjection). */
  captureScreen(source: ScreenCaptureSource): Promise<CapturedImage>;
  canCaptureScreen(source: ScreenCaptureSource): boolean;
  cropImage(uri: string, rect: CropRect): Promise<CapturedImage>;
  recognizeText(uri: string): Promise<RecognizedText>;
  /** Moves the items left by the share extension / share intent into the app's cache and clears the inbox. */
  takeSharedItems(): Promise<SharedItem[]>;
  /** Tells the intent or notification that queued action `id` how it went. */
  completeAction?(id: string, result: IslandActionResult): Promise<void>;
  /** Stores the snapshot (JSON) and redraws every placed widget; `null` empties them. */
  setWidgetSnapshot?(snapshot: string | null): Promise<void>;
  /** Android only: the chat bubble and window over other apps. */
  canDrawOverlays?(): boolean;
  /** Opens the system permission screen; resolves with the state after the user comes back. */
  requestOverlayPermission?(): Promise<boolean>;
  startOverlay?(options: OverlayOptions): Promise<void>;
  stopOverlay?(): Promise<void>;
  isOverlayRunning?(): boolean;
  /** Folds the floating chat window back into the bubble. */
  minimizeFloatingWindow?(): Promise<void>;
  /** Brings the app to the front on a `tesseract://` link. */
  openMainApp?(link: string): Promise<void>;
}

const native = requireOptionalNativeModule<TesseractIslandNative>("TesseractIsland");

const unsupported = (): never => {
  throw new Error("The island module is not available on this platform");
};

export const isIslandAvailable = (): boolean => native !== null;

export const isLiveActivitySupported = (): boolean => native?.isLiveActivitySupported() ?? false;

export const startActivity = (state: IslandState): Promise<string | null> =>
  native ? native.startActivity(state) : Promise.resolve(null);

export const updateActivity = (state: IslandState): Promise<void> =>
  native ? native.updateActivity(state) : Promise.resolve();

export const endActivity = (): Promise<void> => (native ? native.endActivity() : Promise.resolve());

export const currentActivityId = (): string | null => native?.currentActivityId() ?? null;

export const drainActions = (): Promise<IslandAction[]> => (native ? native.drainActions() : Promise.resolve([]));

export const canCaptureScreen = (source: ScreenCaptureSource): boolean => native?.canCaptureScreen(source) ?? false;

export const captureScreen = (source: ScreenCaptureSource = "app"): Promise<CapturedImage> =>
  native ? native.captureScreen(source) : unsupported();

export const cropImage = (uri: string, rect: CropRect): Promise<CapturedImage> =>
  native ? native.cropImage(uri, rect) : unsupported();

export const recognizeText = (uri: string): Promise<RecognizedText> =>
  native ? native.recognizeText(uri) : Promise.resolve({ text: "", blocks: [] });

export const takeSharedItems = (): Promise<SharedItem[]> => (native ? native.takeSharedItems() : Promise.resolve([]));

const noop: EventSubscription = { remove: () => undefined };

export const addIslandActionListener = (listener: (event: IslandAction) => void): EventSubscription =>
  native ? native.addListener("onIslandAction", listener) : noop;

export const addPushTokenListener = (listener: (event: IslandPushToken) => void): EventSubscription =>
  native ? native.addListener("onPushToken", listener) : noop;

export const addSharedItemsListener = (listener: (event: { count: number }) => void): EventSubscription =>
  native ? native.addListener("onSharedItems", listener) : noop;

export const completeAction = (id: string, result: IslandActionResult): Promise<void> =>
  native?.completeAction?.(id, result) ?? Promise.resolve();

/** False on builds made before the widgets. */
export const areWidgetsSupported = (): boolean => typeof native?.setWidgetSnapshot === "function";

export const setWidgetSnapshot = (snapshot: WidgetSnapshot | null): Promise<void> =>
  native?.setWidgetSnapshot?.(snapshot ? JSON.stringify(snapshot) : null) ?? Promise.resolve();

export const isOverlaySupported = (): boolean => typeof native?.startOverlay === "function";

export const canDrawOverlays = (): boolean => native?.canDrawOverlays?.() ?? false;

export const requestOverlayPermission = (): Promise<boolean> => native?.requestOverlayPermission?.() ?? Promise.resolve(false);

export const startOverlay = (options: OverlayOptions): Promise<void> => native?.startOverlay?.(options) ?? Promise.resolve();

export const stopOverlay = (): Promise<void> => native?.stopOverlay?.() ?? Promise.resolve();

export const isOverlayRunning = (): boolean => native?.isOverlayRunning?.() ?? false;

export const minimizeFloatingWindow = (): Promise<void> => native?.minimizeFloatingWindow?.() ?? Promise.resolve();

export const openMainApp = (link: string): Promise<void> => native?.openMainApp?.(link) ?? Promise.resolve();

export const addOverlayListener = (listener: (event: { running: boolean }) => void): EventSubscription =>
  native ? native.addListener("onOverlayChange", listener) : noop;

export { default as DropTargetView, type DropTargetViewProps } from "./src/drop-target-view";
