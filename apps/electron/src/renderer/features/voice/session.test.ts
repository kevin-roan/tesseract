import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LevelListener, RecordedClip } from "./recorder";
import { cancelVoice, finishVoice, recorderApi, registerVoiceTarget, resetVoice, retryVoice, setVoiceBackend, startVoice, toggleVoice, useVoiceStore, type VoiceBackend } from "./session";

const clip = (durationMs = 2000): RecordedClip => ({ blob: new Blob(["audio"], { type: "audio/webm" }), mimeType: "audio/webm;codecs=opus", durationMs });

function fakeRecorder(result: RecordedClip = clip()) {
  let listener: LevelListener = () => undefined;
  const recording = { stop: vi.fn(async () => result), cancel: vi.fn() };
  const start = vi.spyOn(recorderApi, "start").mockImplementation(async (onLevel) => {
    listener = onLevel;
    return recording;
  });
  return { recording, start, level: (level: number, elapsedMs: number) => listener(level, elapsedMs) };
}

function fakeBackend(overrides: Partial<VoiceBackend> = {}): VoiceBackend {
  return {
    upload: vi.fn(async () => "upl_1"),
    transcribe: vi.fn(async () => ({ text: " hello there ", fallbackReason: null })),
    openComposer: vi.fn(),
    deliver: vi.fn(),
    notify: vi.fn(),
    ...overrides,
  };
}

let release: () => void = () => undefined;
beforeEach(() => resetVoice());
afterEach(() => {
  release();
  vi.restoreAllMocks();
});

describe("voice session", () => {
  it("records, transcribes and inserts the text into the active composer", async () => {
    const backend = fakeBackend();
    release = setVoiceBackend(backend);
    const inserted: string[] = [];
    registerVoiceTarget("first", () => inserted.push("first"));
    registerVoiceTarget("second", (text) => inserted.push(text));
    const recorder = fakeRecorder();

    await startVoice();
    expect(useVoiceStore.getState().phase).toBe("recording");
    recorder.level(0.5, 120);
    expect(useVoiceStore.getState()).toMatchObject({ levels: [0.5], elapsedMs: 120 });

    await finishVoice();
    expect(backend.upload).toHaveBeenCalledOnce();
    expect(backend.transcribe).toHaveBeenCalledWith("upl_1");
    expect(inserted).toEqual(["hello there"]);
    expect(useVoiceStore.getState().phase).toBe("idle");
    expect(backend.openComposer).not.toHaveBeenCalled();
  });

  it("opens a new chat when no composer is on screen", async () => {
    const backend = fakeBackend();
    release = setVoiceBackend(backend);
    fakeRecorder();
    await startVoice();
    expect(backend.openComposer).toHaveBeenCalledOnce();
    await finishVoice();
    expect(backend.deliver).toHaveBeenCalledWith("hello there");
  });

  it("drops clips shorter than the minimum", async () => {
    const backend = fakeBackend();
    release = setVoiceBackend(backend);
    fakeRecorder(clip(100));
    await startVoice();
    await finishVoice();
    expect(backend.upload).not.toHaveBeenCalled();
    expect(useVoiceStore.getState().phase).toBe("idle");
  });

  it("keeps a failed clip and retries without uploading it again", async () => {
    const transcribe = vi.fn().mockRejectedValueOnce(new Error("engine down")).mockResolvedValueOnce({ text: "ok", fallbackReason: "no key" });
    const backend = fakeBackend({ transcribe });
    release = setVoiceBackend(backend);
    registerVoiceTarget("composer", vi.fn());
    fakeRecorder();
    await startVoice();
    await finishVoice();
    expect(useVoiceStore.getState()).toMatchObject({ phase: "failed", error: "engine down" });

    retryVoice();
    await vi.waitFor(() => expect(useVoiceStore.getState().phase).toBe("idle"));
    expect(backend.upload).toHaveBeenCalledOnce();
    expect(backend.notify).toHaveBeenCalledWith(expect.stringContaining("no key"));
  });

  it("finishes a press released before the microphone opened, and cancels cleanly", async () => {
    release = setVoiceBackend(fakeBackend());
    const recorder = fakeRecorder(clip(100));
    const starting = startVoice();
    expect(useVoiceStore.getState().phase).toBe("starting");
    toggleVoice();
    await starting;
    expect(recorder.recording.stop).toHaveBeenCalledOnce();
    expect(useVoiceStore.getState().phase).toBe("idle");

    await startVoice();
    cancelVoice();
    expect(recorder.recording.cancel).toHaveBeenCalledOnce();
    expect(useVoiceStore.getState().phase).toBe("idle");
  });

  it("reports a denied microphone", async () => {
    const backend = fakeBackend();
    release = setVoiceBackend(backend);
    vi.spyOn(recorderApi, "start").mockRejectedValue(new DOMException("denied", "NotAllowedError"));
    await startVoice();
    expect(useVoiceStore.getState().phase).toBe("idle");
    expect(backend.notify).toHaveBeenCalledWith(expect.stringContaining("microphone"));
  });
});
