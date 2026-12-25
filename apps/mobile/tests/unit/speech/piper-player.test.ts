import type { TesseractClient } from "@tesseract/client";
import { sampleTtsStatus } from "@tesseract/protocol/fixtures";

import { forgetPiperStatus } from "@/features/speech/services/piper-status";
import { speechPlayer } from "@/features/speech/services/speech-player";
import { setSpeechSource } from "@/features/speech/services/speech-source";
import { useSpeechSettingsStore } from "@/features/speech/store/speech-settings-store";
import { IDLE_SPEECH, useSpeechStore } from "@/features/speech/store/speech-store";

import { createAudioPlayer } from "../../mocks/expo-audio";

const mockSpeak = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock("expo", () => ({
  requireOptionalNativeModule: () => ({ addListener: jest.fn(), speak: (...args: unknown[]) => mockSpeak(...args), stop: jest.fn(async () => undefined), getVoices: jest.fn(async () => []) }),
}));
jest.mock("expo-file-system", () => ({
  Paths: { cache: "cache" },
  File: class {
    uri: string;
    constructor(_folder: string, name: string) {
      this.uri = name;
    }
    create() {}
    write() {}
    delete() {}
  },
}));

type Status = { playing: boolean; didJustFinish: boolean };
let players: ((status: Status) => void)[] = [];

const installed = { ...sampleTtsStatus, voices: sampleTtsStatus.voices.map((voice) => ({ ...voice, installed: true })) };
const synthesizeSpeech = jest.fn(async (_body: object) => new ArrayBuffer(8));
const client = (tts: () => Promise<unknown>) => ({ tts, synthesizeSpeech }) as unknown as TesseractClient;
const flush = () => jest.advanceTimersByTimeAsync(0);
const state = () => useSpeechStore.getState();

beforeEach(() => {
  jest.useFakeTimers();
  speechPlayer.stop();
  forgetPiperStatus();
  useSpeechSettingsStore.getState().reset();
  useSpeechStore.setState(IDLE_SPEECH);
  players = [];
  jest.clearAllMocks();
  createAudioPlayer.mockImplementation(() => ({
    addListener: (_: string, listener: (status: Status) => void) => {
      players.push(listener);
      return { remove: jest.fn() };
    },
    play: jest.fn(),
    remove: jest.fn(),
  }));
});

afterEach(() => {
  speechPlayer.stop();
  setSpeechSource(null);
  jest.useRealTimers();
});

describe("reading with a Piper voice", () => {
  it("plays the computer's clips one sentence after another", async () => {
    setSpeechSource(client(async () => installed));
    void speechPlayer.play("a", "First one. Second one.");
    await flush();
    expect(synthesizeSpeech.mock.calls.map(([body]) => body)).toEqual([
      { voice: "en_US-lessac-medium", text: "First one.", rate: 1 },
      { voice: "en_US-lessac-medium", text: "Second one.", rate: 1 },
    ]);
    players[0]!({ playing: true, didJustFinish: false });
    expect(state().status).toBe("speaking");
    players[0]!({ playing: false, didJustFinish: true });
    await flush();
    players[1]!({ playing: true, didJustFinish: false });
    expect(state().sentence).toBe("Second one.");
    players[1]!({ playing: false, didJustFinish: true });
    expect(state()).toEqual(IDLE_SPEECH);
    expect(mockSpeak).not.toHaveBeenCalled();
  });

  it("falls back to the device's voice when Piper fails", async () => {
    synthesizeSpeech.mockRejectedValueOnce(new Error("Piper failed"));
    setSpeechSource(client(async () => installed));
    void speechPlayer.play("a", "Only one.");
    await flush();
    expect(mockSpeak).toHaveBeenCalledWith(expect.any(String), "Only one.", { rate: 1, pitch: 1, volume: 1 });
  });

  it("reads what was written for the reply, or the reply itself when that fails", async () => {
    setSpeechSource(client(async () => installed));
    void speechPlayer.play("a", "| a | table |", async () => "It is a table.");
    expect(state()).toEqual({ ...IDLE_SPEECH, activeId: "a", status: "loading" });
    await flush();
    void speechPlayer.play("b", "Plain reply.", () => Promise.reject(new Error("offline")));
    await flush();
    expect(synthesizeSpeech.mock.calls.map(([body]) => (body as { text: string }).text)).toEqual(["It is a table.", "Plain reply."]);
  });

  it("cancels while the words are being written", async () => {
    setSpeechSource(client(async () => installed));
    const write = jest.fn(async (_signal: AbortSignal) => "Too late.");
    void speechPlayer.play("a", "Reply.", write);
    speechPlayer.pause();
    await flush();
    expect(write.mock.calls[0]![0].aborted).toBe(true);
    expect(state()).toEqual(IDLE_SPEECH);
    expect(synthesizeSpeech).not.toHaveBeenCalled();
  });

  it("reads with the device when the computer has no Piper voices to offer", async () => {
    setSpeechSource(client(async () => Promise.reject(new Error("Not found"))));
    void speechPlayer.play("a", "Only one.");
    await flush();
    expect(synthesizeSpeech).not.toHaveBeenCalled();
    expect(mockSpeak).toHaveBeenCalledTimes(1);
  });
});
