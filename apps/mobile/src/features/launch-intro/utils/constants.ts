export const EMBER_COUNT = 3600;
export const EMBER_SEED = 7;
export const PLUME_COUNT = 13;

/** Dust cools from white-hot at the letters to dim ash far out; the last step is the lettering itself. */
export const EMBER_STEPS = [
  { color: "#8A7256", alpha: 0.6 },
  { color: "#A5492F", alpha: 0.8 },
  { color: "#DB6A2C", alpha: 0.85 },
  { color: "#F7A02E", alpha: 0.95 },
  { color: "#FFC94F", alpha: 1 },
  { color: "#FFF1CC", alpha: 1 },
] as const;

export const EMBER_SIZE = 1.15;
export const HALO_SIZE = 5;
export const HALO_ALPHA = 0.07;
/** First color step hot enough to carry a halo. */
export const HALO_FROM_STEP = 2;

export const WORDMARK_WIDTH_RATIO = 0.62;
export const WORDMARK_MAX_WIDTH = 380;
export const GLOW_BLUR = 34;
export const GLOW_ALPHA = 0.75;

/** Shares of the forming phase: the first letter lands at `FIRST_LANDING`, the last one `LANDING_SWEEP` later. */
export const FIRST_LANDING = 0.44;
export const LANDING_SWEEP = 0.46;
export const LANDING_JITTER = 0.1;
export const GLYPH_FADE = 0.12;
export const GLOW_DECAY = 0.3;
