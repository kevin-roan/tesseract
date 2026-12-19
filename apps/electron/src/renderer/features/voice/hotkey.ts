import { VOICE_HOTKEY } from "./constants";

export function isVoiceHotkey(event: Pick<KeyboardEvent, "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">): boolean {
  return event.code === VOICE_HOTKEY.code && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

/** Releasing either key of the chord ends a push-to-talk hold. */
export function releasesVoiceHotkey(event: Pick<KeyboardEvent, "code" | "key">): boolean {
  return event.code === VOICE_HOTKEY.code || event.key === "Alt";
}

/** Plain Space (no modifiers), the key that opens voice mode when held in an empty composer. */
export function isPlainSpace(event: Pick<KeyboardEvent, "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"> & { isComposing?: boolean }): boolean {
  return event.code === VOICE_HOTKEY.code && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.isComposing;
}

/** Hold-Space only claims an empty composer that takes dictation, so typing spaces in a draft is never intercepted. */
export function isEmptyComposerField(target: EventTarget | null): boolean {
  return target instanceof HTMLTextAreaElement && target.hasAttribute("data-voice-field") && target.value.trim() === "";
}
