import { H264_LEVELS, H264_PROFILES } from "./constants";

export interface Size {
  width: number;
  height: number;
}

function even(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2);
}

/** The encoded size: the longest edge at most `maxSize`, same aspect, even dimensions (H.264 needs them). */
export function targetSize(source: Size, maxSize: number): Size {
  const scale = Math.min(1, maxSize / Math.max(source.width, source.height));
  return { width: even(source.width * scale), height: even(source.height * scale) };
}

/** `avc1` strings to try, each with the lowest level that carries this size and rate. */
export function h264Codecs({ width, height }: Size, fps: number): string[] {
  const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const level = H264_LEVELS.find(([, frame, second]) => macroblocks <= frame && macroblocks * fps <= second) ?? H264_LEVELS[H264_LEVELS.length - 1]!;
  return H264_PROFILES.map((profile) => `avc1.${profile}${level[0].toString(16).toUpperCase().padStart(2, "0")}`);
}
