import { describe, expect, it } from "vitest";
import { isVoiceHotkey, releasesVoiceHotkey } from "./hotkey";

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
});
