import { Colors } from "@/theme";

/** A blip shorter than this (a launch, a quick socket swap) never shows the island. */
export const CONNECTION_GRACE_MS = 1_500;
/** How long the green "connected" state stays before the island folds away. */
export const CONNECTED_HOLD_MS = 1_600;

/** Top safe-area inset of iPhones with a Dynamic Island (59 on 14 Pro – 15, 62 on 16 Pro); notched ones are 44–50. */
export const DYNAMIC_ISLAND_MIN_INSET = 54;
/** The island's top edge sits this far above the bottom of the safe-area inset. */
export const DYNAMIC_ISLAND_INSET_OFFSET = 48;
export const DYNAMIC_ISLAND_WIDTH = 126;
export const DYNAMIC_ISLAND_HEIGHT = 37;
/** Room on each side of the hardware island for the icon (leading) and the label (trailing). */
export const ISLAND_SIDE_WIDTH = 92;
/** Ring drawn around the hardware island so its edge glows too. */
export const ISLAND_RING = 3;
export const ISLAND_SCREEN_MARGIN = 8;

/** Phase colors in order: danger, warning, success. */
export const PHASE_TONE_INDEX = { offline: 0, reconnecting: 1, connected: 2 } as const;

export const ISLAND_EXPAND_SPRING = { damping: 18, stiffness: 190, mass: 0.9 } as const;
export const ISLAND_COLLAPSE_MS = 380;
export const ISLAND_TONE_MS = 450;
export const ISLAND_GLOW_PULSE_MS = 1_100;
export const ISLAND_SPIN_MS = 1_100;
/** Status-bar pill: how far above its resting place it starts. */
export const BAR_ENTER_OFFSET = 24;
export const BAR_GAP = 6;

export const ISLAND_SURFACE = Colors.graphite.background;
export const ISLAND_TEXT = Colors.graphite.text;
/** Bright tones read on the always-black island whatever the app scheme. */
export const PHASE_COLORS = {
  offline: Colors.graphite.dangerSolid,
  reconnecting: Colors.graphite.warningSolid,
  connected: Colors.graphite.successSolid,
} as const;
export const TONE_SCALE = [PHASE_COLORS.offline, PHASE_COLORS.reconnecting, PHASE_COLORS.connected];
export const PHASE_ICON_SIZE = 18;
