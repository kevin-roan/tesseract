import type { Tone } from "@/lib/tone";

/** Solid bar colors with white text: dark enough to read on any theme. */
export const BANNER_COLORS = {
  danger: "#740000",
  success: "#005A1A",
  warning: "#7A4B00",
  info: "#0B4A8A",
  neutral: "#27272A",
} as const satisfies Record<Tone, string>;

export type BannerColor = (typeof BANNER_COLORS)[Tone];

export const BANNER_TEXT = "#FFFFFF";
export const BANNER_ACTION_SURFACE = "#1F1F1F";
