import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAVE_GRACE_MS } from "./constants";
import { speechApi } from "./engine";
import { configureSpeech, pauseSpeech, playSpeech, resumeSpeech, skipSpeech, stopSpeech, toggleSpeech, useSpeechStore } from "./player";
import { createTestEngine } from "./test-engine";
import { enterSpeechView } from "./viewers";

const real = speechApi.engine;
const TEXT = "One here. Two here. Three here.";
const flush = () => vi.advanceTimersByTimeAsync(0);
let test = createTestEngine();

beforeEach(() => {
  vi.useFakeTimers();
  test = createTestEngine();
  speechApi.engine = test.engine;
  configureSpeech({ rate: 1, voiceId: "" });
});
afterEach(() => {
  stopSpeech();
  speechApi.engine = real;
  vi.useRealTimers();
});

describe("speech player", () => {
  it("reads sentence by sentence and ends idle", async () => {
    playSpeech("a", TEXT);
    expect(useSpeechStore.getState()).toMatchObject({ activeId: "a", status: "speaking", index: 0 });
    for (const text of ["One here.", "Two here.", "Three here."]) {
      expect(test.last().text).toBe(text);
      test.last().finish();
      await flush();
    }
    expect(useSpeechStore.getState()).toMatchObject({ activeId: null, status: "idle" });
  });

  it("pauses, resumes the same sentence and skips", async () => {
    playSpeech("a", TEXT);
    skipSpeech(1);
    pauseSpeech();
    await flush();
    expect(test.last().signal.aborted).toBe(true);
    expect(useSpeechStore.getState()).toMatchObject({ status: "paused", index: 1 });
    skipSpeech(1);
    expect(useSpeechStore.getState()).toMatchObject({ status: "paused", index: 2 });
    skipSpeech(-1);
    resumeSpeech();
    expect(test.last().text).toBe("Two here.");
    skipSpeech(2);
    expect(useSpeechStore.getState().status).toBe("idle");
  });

  it("replaces the reply being read and silences it", () => {
    toggleSpeech("a", TEXT);
    const first = test.last();
    toggleSpeech("b", "Other.");
    expect(first.signal.aborted).toBe(true);
    expect(useSpeechStore.getState().activeId).toBe("b");
  });

  it("applies a new speed to the sentence being read", () => {
    playSpeech("a", TEXT);
    configureSpeech({ rate: 1.5, voiceId: "de" });
    expect(test.spoken.map(({ text, options }) => [text, options.rate])).toEqual([
      ["One here.", 1],
      ["One here.", 1.5],
    ]);
  });

  it("reports failures", async () => {
    playSpeech("a", TEXT);
    test.last().fail("no audio");
    await flush();
    expect(useSpeechStore.getState()).toMatchObject({ activeId: "a", status: "idle", error: "no audio" });
    playSpeech("b", "---");
    expect(useSpeechStore.getState()).toMatchObject({ activeId: "b", status: "idle", error: "There is nothing to read in this reply." });
  });

  it("keeps reading while another view shows the reply, and stops when none does", async () => {
    const leave = enterSpeechView(["a"]);
    playSpeech("a", TEXT);
    leave();
    const leaveNext = enterSpeechView(["a", "b"]);
    await vi.advanceTimersByTimeAsync(LEAVE_GRACE_MS);
    expect(useSpeechStore.getState().status).toBe("speaking");
    leaveNext();
    await vi.advanceTimersByTimeAsync(LEAVE_GRACE_MS);
    expect(useSpeechStore.getState().status).toBe("idle");
  });
});
