import type { DesktopPointerMode } from "@tesseract/protocol";

import type { OrbDock } from "@/features/island/types";
import { MinTouchTarget, ShellSize } from "@/theme";

export const DEFAULT_BUBBLE_DOCK: OrbDock = { edge: "left", offset: 0.5 };

export const BUBBLE_SIZE = 56;

export const SCREEN_HEADER_HEIGHT = MinTouchTarget;

export const SCREEN_WINDOW = {
  /** Fits the four controls and a few letters of the name. */
  minWidth: 232,
  /** Share of the free space's shorter side a new window takes. */
  widthRatio: 0.62,
  defaultMaxWidth: 360,
  /** Room for the reconnect note; flatter pictures get bars. */
  minPicture: 96,
  /** Share of the free height a window may take; taller pictures get bars. */
  heightRatio: 0.8,
  /** Clears the header of the screen under it. */
  topOffset: ShellSize.header,
} as const;

/** Picture shape until the computer reports one. */
export const DEFAULT_ASPECT = 16 / 10;

/** Kept free above the keyboard for the composer of the chat underneath. */
export const COMPOSER_ROOM = 120;

/** The window has no mode switch: a swipe scrolls, a tap clicks, and holding first drags or right-clicks. */
export const FLOATING_POINTER_MODE: DesktopPointerMode = "scroll";

/** The page fills the window and hides its own "view only" badge. */
export const FLOATING_PAGE = { insets: { top: 0, bottom: 0 }, immersive: true } as const;
