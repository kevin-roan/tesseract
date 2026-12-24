import { useSpeechSettingsStore } from "@/features/speech/store/speech-settings-store";
import { DEFAULT_SPEECH_SETTINGS, SPEECH_RANGES } from "@/features/speech/utils/constants";
import { clampLevel, sanitizeSpeechSettings } from "@/features/speech/utils/settings";

beforeEach(() => useSpeechSettingsStore.getState().reset());

describe("speech settings", () => {
  it("keeps levels in range and on their steps", () => {
    expect(clampLevel("rate", 99)).toBe(SPEECH_RANGES.rate.max);
    expect(clampLevel("rate", 0)).toBe(SPEECH_RANGES.rate.min);
    expect(clampLevel("rate", 1.23)).toBe(1.25);
    expect(clampLevel("pitch", Number.NaN)).toBe(DEFAULT_SPEECH_SETTINGS.pitch);
    expect(clampLevel("volume", "loud")).toBe(DEFAULT_SPEECH_SETTINGS.volume);
  });

  it("falls back to defaults for anything damaged", () => {
    expect(sanitizeSpeechSettings({})).toEqual(DEFAULT_SPEECH_SETTINGS);
    expect(sanitizeSpeechSettings({ voiceId: 3 as never, rate: 2 })).toEqual({ ...DEFAULT_SPEECH_SETTINGS, rate: 2 });
  });

  it("updates one setting at a time and resets", () => {
    const { update, reset } = useSpeechSettingsStore.getState();
    update({ rate: 1.5 });
    update({ voiceId: "v" });
    expect(useSpeechSettingsStore.getState()).toMatchObject({ ...DEFAULT_SPEECH_SETTINGS, rate: 1.5, voiceId: "v" });
    reset();
    expect(useSpeechSettingsStore.getState()).toMatchObject(DEFAULT_SPEECH_SETTINGS);
  });
});
