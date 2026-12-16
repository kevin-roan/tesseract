import { VOICE_HOTKEY } from "./constants";

export function isVoiceHotkey(event: Pick<KeyboardEvent, "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">): boolean {
  return event.code === VOICE_HOTKEY.code && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

/** Releasing either key of the chord ends a push-to-talk hold. */
export function releasesVoiceHotkey(event: Pick<KeyboardEvent, "code" | "key">): boolean {
  return event.code === VOICE_HOTKEY.code || event.key === "Alt";
}
