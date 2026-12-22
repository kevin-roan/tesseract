import { DEFAULT_SETTINGS } from "../../../shared/defaults";
import type { KeyBinding, KeybindingOverrides } from "../../../shared/keybindings";
import { resolveBindings } from "../../app/shortcuts/bindings";
import { keyContextValues } from "../../app/shortcuts/context";
import { describe, expect, it } from "vitest";
import { isEmptyComposerField, isPlainSpace, pressedVoiceHotkey, releasesVoiceHotkey } from "./hotkey";

const key = (patch: Partial<KeyboardEvent>) => ({ code: "Space", key: " ", altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, ...patch });

describe("voice hotkey", () => {
  const press = (patch: Partial<KeyboardEvent>, voiceDictate?: KeyBinding[]) => {
    const settings = { ...DEFAULT_SETTINGS, keybindings: (voiceDictate ? { voiceDictate } : {}) as KeybindingOverrides };
    return pressedVoiceHotkey(key(patch), resolveBindings(settings, "linux"), keyContextValues());
  };

  it("matches Alt+Space only by default", () => {
    expect(press({})).not.toBeNull();
    expect(press({ key: "\u00a0" })).not.toBeNull();
    expect(press({ altKey: false })).toBeNull();
    expect(press({ ctrlKey: true })).toBeNull();
    expect(press({ code: "KeyA", key: "a" })).toBeNull();
  });

  it("follows the configured keys, or none", () => {
    const custom = [{ keys: "Ctrl+Shift+D", when: "" }];
    expect(press({}, custom)).toBeNull();
    const held = press({ code: "KeyD", key: "D", altKey: false, ctrlKey: true, shiftKey: true }, custom)!;
    for (const [code, name] of [["KeyD", "d"], ["ControlLeft", "Control"], ["ShiftLeft", "Shift"]] as const) expect(releasesVoiceHotkey({ code, key: name }, held)).toBe(true);
    expect(releasesVoiceHotkey({ code: "AltLeft", key: "Alt" }, held)).toBe(false);
    expect(press({}, [])).toBeNull();
    expect(press({}, [{ keys: "Alt+Space v", when: "" }])).toBeNull();
  });

  it("ends a hold when either key is released", () => {
    const held = press({})!;
    expect(releasesVoiceHotkey({ code: "Space", key: " " }, held)).toBe(true);
    expect(releasesVoiceHotkey({ code: "AltLeft", key: "Alt" }, held)).toBe(true);
    expect(releasesVoiceHotkey({ code: "KeyA", key: "a" }, held)).toBe(false);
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

describe("voice hold in Vim mode", () => {
  it("leaves Space to the leader outside insert mode", () => {
    const area = document.createElement("textarea");
    area.setAttribute("data-voice-field", "");
    area.setAttribute("data-vim-mode", "insert");
    expect(isEmptyComposerField(area)).toBe(true);
    area.setAttribute("data-vim-mode", "normal");
    expect(isEmptyComposerField(area)).toBe(false);
  });
});
