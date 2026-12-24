import { act, renderHook } from "@testing-library/react-native";
import { Platform } from "react-native";

import { isSpeechAvailable, listVoices, speechPlayer } from "@/features/speech/services/speech-player";
import { setMicrophoneBusy, useMicrophoneStore } from "@/features/speech/store/microphone-store";
import { useSpeechSettingsStore } from "@/features/speech/store/speech-settings-store";
import { IDLE_SPEECH, useSpeechStore } from "@/features/speech/store/speech-store";
import {
  SPEECH_ERRORS,
  SPEECH_EVENTS,
  SPEECH_LOOKAHEAD,
  SPEECH_SETTINGS_DEBOUNCE_MS,
  SPEECH_START_TIMEOUT_MS,
  VOICES_TIMEOUT_MS,
} from "@/features/speech/utils/engine-constants";
import { useVoicePlayback } from "@/features/voice/hooks/use-voice-playback";
import { useVoiceRecorder } from "@/features/voice/hooks/use-voice-recorder";
import { startDictation } from "@/features/voice/services/dictation";

import { player as audioPlayer, recorder, setAudioModeAsync } from "../../mocks/expo-audio";

type Spoken = { id: string; text: string; options: { rate: number; pitch: number; volume: number; voice?: string } };
type Listener = (event: object) => void;

const mockListeners = new Map<string, Listener>();
const mockLog: string[] = [];
let mockQueue: Spoken[] = [];
let mockHistory: Spoken[] = [];

const mockSpeech = {
  addListener: jest.fn((name: string, listener: Listener) => {
    mockListeners.set(name, listener);
    return { remove: () => mockListeners.delete(name) };
  }),
  speak: jest.fn(async (id: string, text: string, options: Spoken["options"]) => {
    if (options.voice === "gone") throw new Error("InvalidVoice");
    mockLog.push("speak");
    mockQueue.push({ id, text, options });
    mockHistory.push({ id, text, options });
  }),
  stop: jest.fn(async () => {
    mockLog.push("stop");
    mockQueue = [];
  }),
  getVoices: jest.fn(async (): Promise<object[]> => []),
};

const mockRecognizer = {
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  getSupportedLocales: jest.fn(async () => ({ locales: ["en-US"] })),
  start: jest.fn(() => mockLog.push("listen")),
  stop: jest.fn(),
  abort: jest.fn(),
};

jest.mock("expo", () => ({
  requireOptionalNativeModule: (name: string) =>
    new Proxy({}, { get: (_, key) => Reflect.get(name === "ExpoSpeech" ? mockSpeech : mockRecognizer, key) }),
}));
jest.mock("@/features/attachments/hooks/use-upload-source", () => ({ useUploadSource: () => ({ uri: "http://x/voice" }) }));

const TEXT = "First sentence here. Second one. Third one. Fourth one. Fifth one.";

const state = () => useSpeechStore.getState();
const flush = () => jest.advanceTimersByTimeAsync(0);
const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const emit = (name: keyof typeof SPEECH_EVENTS, event: object) => mockListeners.get(SPEECH_EVENTS[name])?.(event);
const texts = () => mockQueue.map(({ text }) => text);
const start = () => emit("started", { id: mockQueue[0].id });
const word = (charIndex: number) => emit("boundary", { id: mockQueue[0].id, charIndex, charLength: 1 });
const finishOne = () => emit("done", { id: mockQueue.shift()!.id });
const settings = (patch: Parameters<ReturnType<typeof useSpeechSettingsStore.getState>["update"]>[0]) =>
  useSpeechSettingsStore.getState().update(patch);

async function speaking(markdown = TEXT) {
  await speechPlayer.play("a", markdown);
  start();
}

beforeEach(async () => {
  jest.useFakeTimers();
  setMicrophoneBusy(false);
  speechPlayer.stop();
  useSpeechSettingsStore.getState().reset();
  await flush();
  mockQueue = [];
  mockHistory = [];
  mockLog.length = 0;
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe("reading", () => {
  it("is available with the native module", () => expect(isSpeechAvailable()).toBe(true));

  it("keeps a small lookahead and tops it up until the end", async () => {
    const playing = speechPlayer.play("a", TEXT);
    expect(state()).toMatchObject({ activeId: "a", status: "loading", progress: 0, sentence: "First sentence here." });
    await playing;
    expect(texts()).toEqual(["First sentence here.", "Second one.", "Third one."]);
    start();
    expect(state().status).toBe("speaking");

    const progress = [state().progress];
    while (mockQueue.length > 0) {
      expect(mockQueue.length).toBeLessThanOrEqual(SPEECH_LOOKAHEAD);
      finishOne();
      if (mockQueue.length > 0) start();
      progress.push(state().progress);
    }
    expect(mockHistory.map(({ text }) => text).join(" ")).toBe(TEXT);
    expect(new Set(mockHistory.map(({ id }) => id)).size).toBe(5);
    expect(progress.slice(0, -1)).toEqual([...progress.slice(0, -1)].sort((a, b) => a - b));
    expect(state()).toEqual(IDLE_SPEECH);
    expect(mockSpeech.stop).not.toHaveBeenCalled();
    await wait(SPEECH_START_TIMEOUT_MS);
    expect(state()).toEqual(IDLE_SPEECH);
  });

  it("writes progress only when the percentage changes", async () => {
    await speaking(`${"word ".repeat(70)}end. ${"More text here. ".repeat(100)}`);
    const writes = jest.fn();
    const unsubscribe = useSpeechStore.subscribe(writes);
    for (let index = 0; index < 100; index++) word(index);
    unsubscribe();
    expect(writes.mock.calls.length).toBeLessThanOrEqual(6);
    expect(state().progress).toBeGreaterThan(0);
  });

  it("lets the last of two quick plays win", async () => {
    await Promise.all([speechPlayer.play("a", "Old text."), speechPlayer.play("b", "New text.")]);
    expect(texts()).toEqual(["New text."]);
    expect(state().activeId).toBe("b");
  });

  it("silences the old message before reading the new one, ignoring its late events", async () => {
    await speaking();
    const old = mockQueue[0].id;
    mockLog.length = 0;
    await speechPlayer.play("b", "New text.");
    expect(mockLog).toEqual(["stop", "speak"]);
    emit("stopped", { id: old });
    emit("done", { id: old });
    emit("boundary", { id: old, charIndex: 5, charLength: 1 });
    expect(state()).toMatchObject({ activeId: "b", status: "loading", progress: 0 });
  });

  it("doesn't speak when stopped before it got going", async () => {
    const playing = speechPlayer.play("a", TEXT);
    speechPlayer.stop();
    await playing;
    expect(mockSpeech.speak).not.toHaveBeenCalled();
    expect(state()).toEqual(IDLE_SPEECH);
  });

  it("speeds up gently on iOS and passes no voice or language by default", async () => {
    settings({ rate: 2 });
    await speechPlayer.play("a", "Hi.");
    expect(mockQueue[0].options).toEqual({ rate: 1.3, pitch: 1, volume: 1 });
  });

  it("waits for Android's engine and uses the real rate there", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    let ready = (_: object[]) => {};
    mockSpeech.getVoices.mockReturnValueOnce(new Promise((resolve) => (ready = resolve)));
    settings({ rate: 2 });
    const playing = speechPlayer.play("a", "Hi.");
    await flush();
    expect(mockSpeech.speak).not.toHaveBeenCalled();
    ready([]);
    await playing;
    expect(mockQueue[0].options.rate).toBe(2);
    expect(setAudioModeAsync).not.toHaveBeenCalled();
  });

  it("holds the audio session only while reading", async () => {
    await speaking();
    expect(setAudioModeAsync).toHaveBeenLastCalledWith(expect.objectContaining({ allowsRecording: false, playsInSilentMode: true, shouldPlayInBackground: true }));
    speechPlayer.pause();
    expect(setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: false, playsInSilentMode: true });
    expect(setAudioModeAsync).toHaveBeenCalledTimes(2);
    speechPlayer.stop();
    expect(setAudioModeAsync).toHaveBeenCalledTimes(2);
  });
});

describe("pausing and moving", () => {
  it("resumes from the word it stopped at, twice over", async () => {
    await speaking();
    word(6);
    speechPlayer.pause();
    expect(state().status).toBe("paused");
    expect(mockQueue).toEqual([]);
    speechPlayer.resume();
    await flush();
    expect(texts()).toEqual(["sentence here.", "Second one.", "Third one."]);
    start();
    word(9);
    await speechPlayer.toggle("a", TEXT);
    expect(state().status).toBe("paused");
    await speechPlayer.toggle("a", TEXT);
    expect(texts()[0]).toBe("here.");
  });

  it("resumes from the start of the sentence without word events", async () => {
    await speaking();
    finishOne();
    start();
    speechPlayer.pause();
    speechPlayer.resume();
    await flush();
    expect(texts()[0]).toBe("Second one.");
  });

  it("skips by sentence, clamping at the start and finishing past the end", async () => {
    await speaking();
    speechPlayer.skip(2);
    await flush();
    expect(texts()[0]).toBe("Third one.");
    expect(state()).toMatchObject({ status: "speaking", sentence: "Third one." });
    speechPlayer.skip(-9);
    await flush();
    expect(texts()[0]).toBe("First sentence here.");
    speechPlayer.skip(9);
    await flush();
    expect(state()).toEqual(IDLE_SPEECH);
    expect(mockQueue).toEqual([]);
  });

  it("skips while paused without speaking", async () => {
    await speaking();
    speechPlayer.pause();
    const before = state().progress;
    speechPlayer.skip(1);
    await flush();
    expect(mockQueue).toEqual([]);
    expect(state()).toMatchObject({ status: "paused", sentence: "Second one." });
    expect(state().progress).toBeGreaterThan(before);
    speechPlayer.resume();
    await flush();
    expect(texts()[0]).toBe("Second one.");
  });

  it("pauses when the system stops it", async () => {
    await speaking();
    word(6);
    emit("stopped", { id: mockQueue[0].id });
    expect(state().status).toBe("paused");
    speechPlayer.resume();
    await flush();
    expect(texts()[0]).toBe("sentence here.");
  });
});

describe("settings", () => {
  it("applies changes from the current word, once they settle", async () => {
    await speaking();
    word(6);
    settings({ pitch: 1.2 });
    await wait(SPEECH_SETTINGS_DEBOUNCE_MS - 1);
    settings({ pitch: 1.5 });
    await wait(SPEECH_SETTINGS_DEBOUNCE_MS - 1);
    expect(mockSpeech.stop).not.toHaveBeenCalled();
    await wait(1);
    expect(mockSpeech.stop).toHaveBeenCalledTimes(1);
    expect(mockQueue[0]).toMatchObject({ text: "sentence here.", options: { pitch: 1.5 } });
    expect(state().status).toBe("speaking");
  });

  it("keeps going when a change is taken back", async () => {
    await speaking();
    settings({ rate: 2 });
    settings({ rate: 1 });
    await wait(SPEECH_SETTINGS_DEBOUNCE_MS);
    expect(mockSpeech.stop).not.toHaveBeenCalled();
  });

  it("waits for the resume while paused", async () => {
    await speaking();
    speechPlayer.pause();
    settings({ volume: 0.5, voiceId: "v" });
    await wait(SPEECH_SETTINGS_DEBOUNCE_MS);
    expect(mockQueue).toEqual([]);
    speechPlayer.resume();
    await flush();
    expect(mockQueue[0].options).toMatchObject({ volume: 0.5, voice: "v" });
  });
});

describe("failures", () => {
  it("falls back to the default voice when the saved one is gone", async () => {
    settings({ voiceId: "gone" });
    await speechPlayer.play("a", TEXT);
    await flush();
    expect(texts()).toHaveLength(SPEECH_LOOKAHEAD);
    expect(mockQueue[0].options.voice).toBeUndefined();
    start();
    expect(state()).toMatchObject({ status: "speaking", error: null });
  });

  it("reports a failure and plays again on toggle", async () => {
    mockSpeech.speak.mockRejectedValueOnce(new Error("no"));
    await speechPlayer.play("a", TEXT);
    await flush();
    expect(state()).toEqual({ ...IDLE_SPEECH, activeId: "a", error: SPEECH_ERRORS.failed });
    await speechPlayer.toggle("a", TEXT);
    expect(state()).toMatchObject({ status: "loading", error: null });
    expect(texts()[0]).toBe("First sentence here.");
    emit("error", { id: mockQueue[0].id });
    expect(state().error).toBe(SPEECH_ERRORS.failed);
  });

  it("gives up when nothing starts", async () => {
    await speechPlayer.play("a", TEXT);
    await wait(SPEECH_START_TIMEOUT_MS);
    expect(state()).toEqual({ ...IDLE_SPEECH, activeId: "a", error: SPEECH_ERRORS.timeout });
    expect(mockQueue).toEqual([]);
  });

  it("explains an empty message", async () => {
    await speaking();
    await speechPlayer.play("b", "---");
    expect(state()).toEqual({ ...IDLE_SPEECH, activeId: "b", error: SPEECH_ERRORS.empty });
    expect(mockQueue).toEqual([]);
  });

  it("lists no voices when the engine fails or never answers", async () => {
    mockSpeech.getVoices.mockRejectedValueOnce(new Error("no"));
    expect(await listVoices()).toEqual([]);
    mockSpeech.getVoices.mockReturnValueOnce(new Promise(() => {}));
    const pending = listVoices();
    await wait(VOICES_TIMEOUT_MS);
    expect(await pending).toEqual([]);
  });
});

describe("other audio", () => {
  it("stops for a voice recording, before the session is set up for it", async () => {
    const { result } = await renderHook(() => useVoiceRecorder({ onFinished: jest.fn() }));
    await speaking();
    await act(async () => void (await result.current.start()));
    expect(state()).toEqual(IDLE_SPEECH);
    expect(recorder.record).toHaveBeenCalled();
    expect(setAudioModeAsync).toHaveBeenLastCalledWith({ allowsRecording: true, playsInSilentMode: true });
  });

  it("stays silent while a voice message is recorded, and reads again afterwards", async () => {
    const { result } = await renderHook(() => useVoiceRecorder({ onFinished: jest.fn() }));
    await act(async () => void (await result.current.start()));
    await speechPlayer.play("a", TEXT);
    expect(mockQueue).toEqual([]);
    expect(state()).toEqual(IDLE_SPEECH);
    await act(async () => void (await result.current.cancel()));
    await speaking();
    expect(state().status).toBe("speaking");
  });

  it("frees the microphone when recording can't start or its screen closes", async () => {
    const { result, unmount } = await renderHook(() => useVoiceRecorder({ onFinished: jest.fn() }));
    recorder.prepareToRecordAsync.mockRejectedValueOnce(new Error("no"));
    await act(async () => void (await result.current.start()));
    expect(useMicrophoneStore.getState().busy).toBe(false);
    await act(async () => void (await result.current.start()));
    expect(useMicrophoneStore.getState().busy).toBe(true);
    await unmount();
    expect(useMicrophoneStore.getState().busy).toBe(false);
  });

  it("stops for dictation", async () => {
    await speaking();
    mockLog.length = 0;
    await startDictation({ onTranscript: jest.fn(), onLevel: jest.fn(), onEnd: jest.fn() });
    expect(mockLog).toEqual(["stop", "listen"]);
    expect(state()).toEqual(IDLE_SPEECH);
  });

  it("stops for a voice message", async () => {
    const { result } = await renderHook(() => useVoicePlayback({ id: "u" }));
    await speaking();
    await act(async () => void (await result.current.toggle()));
    expect(state()).toEqual(IDLE_SPEECH);
    expect(audioPlayer.play).toHaveBeenCalled();
  });
});
