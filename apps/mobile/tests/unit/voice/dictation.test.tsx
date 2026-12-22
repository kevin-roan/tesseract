import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";

import RecordingBar from "@/features/voice/components/recording-bar";
import { useDictation } from "@/features/voice/hooks/use-dictation";
import { DICTATION_COPY, DICTATION_ERRORS, DICTATION_SETTLE_MS, EMPTY_TRANSCRIPT, MAX_RECORDING_MS } from "@/features/voice/utils/constants";
import { appendDictation, applyResult, dictationError, pickLocale, transcriptText, volumeToLevel } from "@/features/voice/utils/dictation";

import { setAudioModeAsync } from "../../mocks/expo-audio";

type Listener = (event?: unknown) => void;

const mockListeners = new Map<string, Set<Listener>>();
const mockNative = {
  addListener: jest.fn((name: string, listener: Listener) => {
    const set = mockListeners.get(name) ?? new Set<Listener>();
    mockListeners.set(name, set.add(listener));
    return { remove: () => set.delete(listener) };
  }),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getSupportedLocales: jest.fn(async () => ({ locales: ["de-DE", "en-US"], installedLocales: [] })),
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
};

jest.mock("expo", () => ({
  requireOptionalNativeModule: () => new Proxy({}, { get: (_, key) => mockNative[key as keyof typeof mockNative] }),
}));

const emit = (name: string, event?: unknown) => act(async () => [...(mockListeners.get(name) ?? [])].forEach((listener) => listener(event)));
const say = (transcript: string, isFinal = false) =>
  emit("result", { isFinal, results: transcript ? [{ transcript, confidence: 1, segments: [] }] : [] });
const listenerCount = () => [...mockListeners.values()].reduce((total, set) => total + set.size, 0);

async function startDictating() {
  const onFinished = jest.fn();
  const view = await renderHook(() => useDictation({ onFinished }));
  await act(async () => void (await view.result.current.start()));
  return { ...view, onFinished };
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});

afterEach(async () => {
  await emit("end");
  jest.useRealTimers();
});

describe("dictation helpers", () => {
  it("keeps settled phrases while the current one is still changing", () => {
    const result = (transcript: string, isFinal: boolean) => ({ isFinal, results: [{ transcript, confidence: 1, segments: [] }] });
    let transcript = applyResult(EMPTY_TRANSCRIPT, result("fix the", false));
    transcript = applyResult(transcript, result("Fix the build.", true));
    transcript = applyResult(transcript, result(" then", false));
    expect(transcript).toEqual({ settled: "Fix the build.", interim: "then" });
    expect(transcriptText(transcript)).toBe("Fix the build. then");
    expect(applyResult(transcript, { isFinal: true, results: [] })).toBe(transcript);
  });

  it("continues the draft on the same line", () => {
    expect(appendDictation("", "hello")).toBe("hello");
    expect(appendDictation("Fix this", "now")).toBe("Fix this now");
    expect(appendDictation("Fix this\n", "now")).toBe("Fix this\nnow");
    expect(appendDictation("Fix this", "")).toBe("Fix this");
  });

  it("picks the closest supported locale", () => {
    expect(pickLocale("en_IN", ["en-US", "en-IN"])).toBe("en-IN");
    expect(pickLocale("de-AT", ["en-US", "de-DE"])).toBe("de-DE");
    expect(pickLocale("ml-IN", ["de-DE"])).toBe("en-US");
  });

  it("maps the recognizer's volume onto the waveform", () => {
    expect(volumeToLevel(-2)).toBeLessThan(0.1);
    expect(volumeToLevel(10)).toBe(1);
    expect(volumeToLevel(6)).toBeGreaterThan(volumeToLevel(4));
  });

  it("stays quiet about an ending that lost nothing", () => {
    expect(dictationError("aborted", "x", false)).toBeNull();
    expect(dictationError("no-speech", "x", true)).toBeNull();
    expect(dictationError("no-speech", "x", false)).toBe(DICTATION_ERRORS["no-speech"]);
    expect(dictationError("busy", "Recognizer busy", true)).toBe("Recognizer busy");
  });
});

describe("useDictation", () => {
  it("shows words as they are spoken and hands over the text when stopped", async () => {
    const { result, onFinished } = await startDictating();
    expect(result.current.phase).toBe("recording");
    expect(mockNative.start).toHaveBeenCalledWith(expect.objectContaining({ lang: "en-US", continuous: true, interimResults: true }));

    await say("fix the");
    expect(result.current.transcript).toEqual({ settled: "", interim: "fix the" });
    await say("Fix the build.", true);
    await say("then deploy");
    await emit("volumechange", { value: 10 });
    expect(result.current.levels.at(-1)).toBe(1);
    expect(onFinished).not.toHaveBeenCalled();

    await act(async () => void result.current.stop());
    expect(result.current.phase).toBe("transcribing");
    await say("Then deploy.", true);
    await emit("end");
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledWith("Fix the build. Then deploy.");
    expect(result.current.phase).toBe("idle");
    expect(setAudioModeAsync).toHaveBeenCalledWith({ allowsRecording: false, playsInSilentMode: true });
    expect(listenerCount()).toBe(0);
  });

  it("discards what was said on cancel", async () => {
    const { result, onFinished } = await startDictating();
    await say("never mind");
    await act(async () => void result.current.cancel());
    expect(result.current.phase).toBe("idle");
    await emit("error", { error: "aborted", message: "" });
    await emit("end");
    expect(onFinished).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
  });

  it("holds a new session until the cancelled one has ended", async () => {
    const { result } = await startDictating();
    await act(async () => void result.current.cancel());
    let restarted: Promise<boolean> | undefined;
    await act(async () => {
      restarted = result.current.start();
    });
    expect(mockNative.start).toHaveBeenCalledTimes(1);
    await emit("end");
    await act(async () => void (await restarted));
    expect(mockNative.start).toHaveBeenCalledTimes(2);
    expect(result.current.phase).toBe("recording");
  });

  it("keeps the words when the recognizer fails or never reports the end", async () => {
    const { result, onFinished } = await startDictating();
    await say("half a thought");
    await emit("error", { error: "network", message: "" });
    await act(async () => void jest.advanceTimersByTime(DICTATION_SETTLE_MS));
    expect(onFinished).toHaveBeenCalledWith("half a thought");
    expect(result.current.phase).toBe("idle");
    expect(result.current.error).toBe(DICTATION_ERRORS.network);
  });

  it("explains a denied permission without listening", async () => {
    mockNative.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    const { result } = await startDictating();
    expect(result.current.error).toBe(DICTATION_COPY.denied);
    expect(result.current.phase).toBe("idle");
    expect(mockNative.start).not.toHaveBeenCalled();
  });

  it("stops at the recording limit and when the screen goes away", async () => {
    const { result, unmount } = await startDictating();
    await act(async () => void jest.advanceTimersByTime(MAX_RECORDING_MS));
    expect(mockNative.stop).toHaveBeenCalledTimes(1);
    expect(result.current.phase).toBe("transcribing");
    await unmount();
    expect(mockNative.abort).toHaveBeenCalled();
  });
});

describe("<RecordingBar /> while dictating", () => {
  const props = { phase: "recording" as const, levels: [0.1], elapsedLabel: "0:01", onCancel: jest.fn(), onFinish: jest.fn(), onRetry: jest.fn() };

  it("prompts, then shows the words above the controls", async () => {
    await render(<RecordingBar {...props} transcript={EMPTY_TRANSCRIPT} transcriptPlaceholder={DICTATION_COPY.listening} />);
    expect(screen.getByText("Listening…")).toBeOnTheScreen();

    await render(<RecordingBar {...props} transcript={{ settled: "Fix the build.", interim: "then" }} />);
    await waitFor(() => expect(screen.getByTestId("live-transcript")).toHaveTextContent("Fix the build. then"));
    await fireEvent.press(screen.getByLabelText("Finish recording"));
    expect(props.onFinish).toHaveBeenCalled();
  });

  it("leaves recordings for the computer as they were", async () => {
    await render(<RecordingBar {...props} />);
    expect(screen.queryByTestId("live-transcript")).toBeNull();
  });
});
