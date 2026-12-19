import { describe, expect, it } from "vitest";
import { VOICE } from "./constants";
import { appendTranscript, baseMimeType, formatDuration, levelFromRms, padLevels, pickMimeType, pushLevel, rmsOf, smoothLevels, voiceFileName } from "./levels";

describe("voice levels", () => {
  it("maps microphone loudness to a column level", () => {
    expect(levelFromRms(0)).toBe(VOICE.minLevel);
    expect(levelFromRms(Number.NaN)).toBe(VOICE.minLevel);
    expect(levelFromRms(VOICE.fullScaleRms)).toBe(1);
    expect(levelFromRms(10)).toBe(1);
    expect(rmsOf([128, 128])).toBe(0);
    expect(rmsOf([0, 256])).toBe(1);
  });

  it("keeps the newest levels and pads from the left", () => {
    expect(pushLevel([0.1, 0.2], 0.3, 2)).toEqual([0.2, 0.3]);
    expect(padLevels([0.5], 3)).toEqual([VOICE.minLevel, VOICE.minLevel, 0.5]);
    expect(padLevels([0.1, 0.2, 0.3], 2)).toEqual([0.2, 0.3]);
  });

  it("smooths neighbouring levels and keeps the edges steady", () => {
    expect(smoothLevels([0, 1, 0])).toEqual([0.25, 0.5, 0.25]);
    expect(smoothLevels([0.4])).toEqual([0.4]);
    expect(smoothLevels([])).toEqual([]);
  });

  it("formats durations, file names and mime types", () => {
    expect(formatDuration(65_400)).toBe("1:05");
    expect(baseMimeType("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(voiceFileName("audio/mp4;codecs=mp4a.40.2", new Date("2026-12-16T10:00:00.000Z"))).toBe("voice-message-2026-12-16T10-00-00-000Z.m4a");
    expect(pickMimeType((type) => type.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
    expect(pickMimeType(() => false)).toBeNull();
  });

  it("appends a transcript to the draft", () => {
    expect(appendTranscript("", " hello ")).toBe("hello");
    expect(appendTranscript("Fix it", "please")).toBe("Fix it please");
    expect(appendTranscript("Fix it\n", "please")).toBe("Fix it\nplease");
    expect(appendTranscript("Fix it", "  ")).toBe("Fix it");
  });
});
