import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LEAVE_GRACE_MS } from "./constants";
import { speechApi } from "./engine";
import { configureSpeech, pauseSpeech, playSpeech, resumeSpeech, skipSpeech, stopSpeech, toggleSpeech, useSpeechStore } from "./player";
import { createTestEngine } from "./test-engine";
import type { SpeechScriptWriter, SpokenReply } from "./types";
import { enterSpeechView, hostBackgroundSpeech } from "./viewers";

const real = speechApi.engine;
const TEXT = "One here. Two here. Three here.";
const flush = () => vi.advanceTimersByTimeAsync(0);
const reply = (write: SpeechScriptWriter): SpokenReply => ({ source: { runId: "a" }, write });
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

  it("reads what was written for the reply, or the reply itself when that fails", async () => {
    playSpeech("a", "| a | table |", reply(() => Promise.resolve("It is a table.")));
    expect(useSpeechStore.getState()).toMatchObject({ activeId: "a", status: "preparing" });
    await flush();
    expect(test.last().text).toBe("It is a table.");
    playSpeech("b", "Plain reply.", reply(() => Promise.reject(new Error("offline"))));
    await flush();
    expect(test.last().text).toBe("Plain reply.");
  });

  it("cancels while the words are being written", async () => {
    const write = vi.fn((_signal: AbortSignal) => Promise.resolve("Too late."));
    toggleSpeech("a", TEXT, reply(write));
    toggleSpeech("a", TEXT, reply(write));
    await flush();
    expect(write.mock.calls[0]![0].aborted).toBe(true);
    expect(useSpeechStore.getState().status).toBe("idle");
    expect(test.spoken).toHaveLength(0);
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

  it("reads a chat's reply on in the background where the window has a player for it", async () => {
    const unhost = hostBackgroundSpeech();
    const leave = enterSpeechView(["a"]);
    playSpeech("a", TEXT, reply(() => new Promise((resolve) => setTimeout(() => resolve("Said later."), LEAVE_GRACE_MS * 2))));
    leave();
    await vi.advanceTimersByTimeAsync(LEAVE_GRACE_MS);
    expect(useSpeechStore.getState()).toMatchObject({ status: "preparing", background: true });
    await vi.advanceTimersByTimeAsync(LEAVE_GRACE_MS);
    expect(useSpeechStore.getState()).toMatchObject({ status: "speaking", background: true });
    const back = enterSpeechView(["a"]);
    expect(useSpeechStore.getState()).toMatchObject({ status: "speaking", background: false });
    back();
    await vi.advanceTimersByTimeAsync(LEAVE_GRACE_MS);
    unhost();
    expect(useSpeechStore.getState().status).toBe("idle");
  });

  it("stops a sample that is left, also where replies are read on", async () => {
    const unhost = hostBackgroundSpeech();
    const leave = enterSpeechView(["sample"]);
    playSpeech("sample", TEXT);
    leave();
    await vi.advanceTimersByTimeAsync(LEAVE_GRACE_MS);
    expect(useSpeechStore.getState().status).toBe("idle");
    unhost();
  });
});
