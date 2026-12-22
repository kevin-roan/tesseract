export const KEY_FRAME_INTERVAL_MS = 3_000;
/** Frames waiting in the encoder before new ones are skipped. */
export const MAX_ENCODE_QUEUE = 2;
export const RETRY_DELAY_MS = 30;
/** How long to pause after the main process reported a congested connection. */
export const CONGESTION_PAUSE_MS = 100;
export const JPEG_QUALITY = { normal: 0.7, low: 0.5 } as const;
export const LOW_BIT_RATE = 1_500_000;
export const MAX_CAPTURE_EDGE = 8_192;
export const PROBE_SIZE = { width: 1280, height: 720 } as const;
/** Constrained baseline first (every decoder takes it), then main and high. */
export const H264_PROFILES = ["42E0", "4D00", "6400"] as const;
/** H.264 levels: [level_idc, max macroblocks per frame, max macroblocks per second] (table A-1). */
export const H264_LEVELS = [
  [31, 3_600, 108_000],
  [40, 8_192, 245_760],
  [42, 8_704, 522_240],
  [50, 22_080, 589_824],
  [51, 36_864, 983_040],
  [52, 36_864, 2_073_600],
] as const;
