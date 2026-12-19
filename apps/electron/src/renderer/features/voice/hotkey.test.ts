import { describe, expect, it } from "vitest";
import { isEmptyComposerField, isPlainSpace, isVoiceHotkey, releasesVoiceHotkey } from "./hotkey";

const key = (patch: Partial<KeyboardEvent>) => ({ code: "Space", key: " ", altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, ...patch });

describe("voice hotkey", () => {
  it("matches Alt+Space only", () => {
    expect(isVoiceHotkey(key({}))).toBe(true);
    expect(isVoiceHotkey(key({ altKey: false }))).toBe(false);
    expect(isVoiceHotkey(key({ ctrlKey: true }))).toBe(false);
    expect(isVoiceHotkey(key({ code: "KeyA" }))).toBe(false);
  });

  it("ends a hold when either key is released", () => {
    expect(releasesVoiceHotkey({ code: "Space", key: " " })).toBe(true);
    expect(releasesVoiceHotkey({ code: "AltLeft", key: "Alt" })).toBe(true);
    expect(releasesVoiceHotkey({ code: "KeyA", key: "a" })).toBe(false);
  });

  it("treats only an unmodified Space as the hold key", () => {
    expect(isPlainSpace(key({ altKey: false }))).toBe(true);
    expect(isPlainSpace(key({}))).toBe(false);
    expect(isPlainSpace(key({ altKey: false, shiftKey: true }))).toBe(false);
    expect(isPlainSpace(key({ altKey: false, isComposing: true }))).toBe(false);
  });

  it("claims only an empty voice composer", () => {
    const area = document.createElement("textarea");
    expect(isEmptyComposerField(area)).toBe(false);
    area.setAttribute("data-voice-field", "");
    expect(isEmptyComposerField(area)).toBe(true);
    area.value = "  ";
    expect(isEmptyComposerField(area)).toBe(true);
    area.value = "fix it";
    expect(isEmptyComposerField(area)).toBe(false);
    expect(isEmptyComposerField(document.createElement("input"))).toBe(false);
    expect(isEmptyComposerField(null)).toBe(false);
  });
});
