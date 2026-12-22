import type { Platform } from "../../../shared/runtime";
import { parseAccelerator } from "../../app/shortcuts/match";

const CONTROL_MASK = 0x1f;

/** What a terminal receives for Ctrl+letter; null for any other stroke. */
export function controlByte(stroke: string, platform: Platform): string | null {
  const { ctrl, meta, shift, alt, key } = parseAccelerator(stroke, platform);
  if (!ctrl || meta || shift || alt || !/^[a-z]$/.test(key)) return null;
  return String.fromCharCode(key.charCodeAt(0) & CONTROL_MASK);
}
