import type { Platform } from "../../../../../shared/runtime";
import { parseAccelerator, type KeymapSettings, type ShortcutId } from "../../../../app/shortcuts";
import { KEY_TOKENS } from "../../../../app/shortcuts/constants";
import { splitParts } from "../../../../app/shortcuts/match";
import { FUNCTION_KEY, NAMED_KEYS } from "../constants";
import { KEY_ERRORS as E } from "../labels";
import { impliesVimNormal } from "./contexts";

export type SequenceKeys = Pick<KeymapSettings, "keyPrefix" | "keyLeader">;

const TOKENS: readonly string[] = ["Prefix", "Leader"];
const isKeyOnly = (part: string) => parseAccelerator(part, "linux").key !== "";
const isKnownKey = (key: string) => key.length === 1 || Object.hasOwn(KEY_TOKENS, key) || NAMED_KEYS.has(key) || FUNCTION_KEY.test(key);

export const splitStrokes = (keys: string): string[] => keys.split(/\s+/).filter(Boolean);

function strokeError(stroke: string): string | null {
  const names = splitParts(stroke).filter(isKeyOnly);
  if (names.length === 0) return E.noKey(stroke);
  if (names.length > 1) return E.manyKeys(stroke);
  return isKnownKey(names[0]!.toLowerCase()) ? null : E.unknown(names[0]!);
}

/** The first problem with `keys`, or null when every stroke can be pressed. */
export function keysError(keys: string): string | null {
  const strokes = splitStrokes(keys);
  if (strokes.length === 0) return E.empty;
  for (const stroke of strokes) {
    const error = TOKENS.includes(stroke) ? null : strokeError(stroke);
    if (error) return error;
  }
  return null;
}

/** Dictation is held down, so it cannot be a sequence. */
export function commandKeysError(id: ShortcutId | null, keys: string): string | null {
  if (id === "voiceDictate" && splitStrokes(keys).length > 1) return E.single;
  return keysError(keys);
}

export function leaderError(keys: string): string | null {
  const strokes = splitStrokes(keys);
  if (strokes.length > 1) return E.single;
  if (strokes.some((stroke) => TOKENS.includes(stroke))) return E.token;
  return keysError(keys);
}

export function prefixError(keys: string): string | null {
  const error = leaderError(keys);
  if (error) return error;
  const { ctrl, alt, meta, key } = parseAccelerator(keys, "linux");
  return ctrl || alt || meta || FUNCTION_KEY.test(key) ? null : E.modifier;
}

/** Equal for two accelerators that the same key press triggers. */
export function canonicalStroke(stroke: string, platform: Platform): string {
  const { ctrl, alt, shift, meta, key } = parseAccelerator(stroke, platform);
  const token = Object.hasOwn(KEY_TOKENS, key) ? KEY_TOKENS[key] : undefined;
  const name = token?.code ?? token?.key ?? key;
  const symbol = /^[^\sa-z0-9]$/i.test(name) && name.toLowerCase() === name.toUpperCase();
  return JSON.stringify([ctrl, alt, meta, shift && !symbol, name]);
}

export const canonicalKeys = (keys: string, platform: Platform): string =>
  splitStrokes(keys)
    .map((stroke) => canonicalStroke(stroke, platform))
    .join(" ");

/** Writes the prefix, and in Vim normal mode the leader, as `Prefix` and `Leader`, so the keys follow when those change. */
export function withSequenceTokens(keys: string, when: string, settings: SequenceKeys, platform: Platform): string {
  const strokes = splitStrokes(keys);
  const same = (stroke: string | undefined, key: string) => stroke !== undefined && key !== "" && canonicalStroke(stroke, platform) === canonicalStroke(key, platform);
  if (strokes[0] === "Prefix" || same(strokes[0], settings.keyPrefix)) {
    strokes[0] = "Prefix";
    if (same(strokes[1], settings.keyPrefix)) strokes[1] = "Prefix";
  } else if (strokes.length > 1 && same(strokes[0], settings.keyLeader) && impliesVimNormal(when)) strokes[0] = "Leader";
  return strokes.join(" ");
}
