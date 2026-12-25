import type { TesseractClient } from "@tesseract/client";
import { PIPER_VOICE_PREFIX, resolveReadAloudVoice, type TtsStatus } from "@tesseract/protocol";

import { useMicrophoneStore } from "../store/microphone-store";
import { useSpeechSettingsStore } from "../store/speech-settings-store";
import { IDLE_SPEECH, type SpeechState, useSpeechStore } from "../store/speech-store";
import type { SpeechPlayer, SpeechScriptWriter, SpeechStatus, SpeechVoice } from "../types";
import {
  PIPER_START_TIMEOUT_MS,
  SPEECH_ERRORS,
  SPEECH_EVENTS,
  SPEECH_LOOKAHEAD,
  SPEECH_SETTINGS_DEBOUNCE_MS,
  SPEECH_START_TIMEOUT_MS,
  VOICES_TIMEOUT_MS,
} from "../utils/engine-constants";
import { toSpeechChunks } from "../utils/speakable";
import { toSpeechVoices } from "../utils/native-voices";
import { piperSpeech } from "./piper-speech";
import { piperStatus } from "./piper-status";
import { holdAudioSession, releaseAudioSession } from "./speech-audio-session";
import { speechModule, utteranceOptions, type UtteranceOptions, whenSpeechReady } from "./speech-native";
import { speechSource } from "./speech-source";

/** A message being read, and how far it got. */
type Reading = {
  id: string;
  chunks: string[];
  /** Characters before each chunk. */
  starts: number[];
  length: number;
  index: number;
  offset: number;
  started: boolean;
  paused: boolean;
  /** A voice that failed, so the default one is used instead. */
  rejectedVoice: string | null;
  /** The computer the reply is on, and its Piper voices; both null to read with the device. */
  client: TesseractClient | null;
  tts: TtsStatus | null;
};

/** What was handed to the system since it was last silenced. Events for anything else are stale. */
type Batch = {
  options: UtteranceOptions;
  next: number;
  utterances: Map<string, { index: number; base: number }>;
};

type Timer = ReturnType<typeof setTimeout>;

const idPrefix = `speech-${Date.now().toString(36)}-`;

let reading: Reading | null = null;
let batch: Batch | null = null;
/** Waiting for what to say; nothing is being read meanwhile. */
let preparing: { id: string; aborter: AbortController } | null = null;
let sequence = 0;
let closing: Promise<unknown> = Promise.resolve();
let startTimer: Timer | undefined;
let settingsTimer: Timer | undefined;
let connected = false;

function publish(next: SpeechState): void {
  const current = useSpeechStore.getState();
  const changed = (Object.keys(next) as (keyof SpeechState)[]).some((key) => next[key] !== current[key]);
  if (changed) useSpeechStore.setState(next);
}

function publishReading(target: Reading): void {
  const status: SpeechStatus = target.paused ? "paused" : target.started ? "speaking" : "loading";
  const position = target.starts[target.index] + target.offset;
  publish({
    activeId: target.id,
    status,
    progress: Math.floor((position / target.length) * 100) / 100,
    sentence: target.chunks[target.index],
    error: null,
  });
}

const isPiper = ({ voice }: UtteranceOptions) => voice?.startsWith(PIPER_VOICE_PREFIX) === true;

function silence(): void {
  clearTimeout(startTimer);
  clearTimeout(settingsTimer);
  if (!batch) return;
  const { options } = batch;
  batch = null;
  if (isPiper(options)) void piperSpeech.stop();
  else if (speechModule) closing = speechModule.stop().catch(() => undefined);
}

function cancelPreparing(): void {
  preparing?.aborter.abort();
  preparing = null;
}

function end(state: SpeechState): void {
  cancelPreparing();
  silence();
  releaseAudioSession();
  reading = null;
  publish(state);
}

const fail = (activeId: string, error: string) => end({ ...IDLE_SPEECH, activeId, error });

function finish(): void {
  batch = null;
  end(IDLE_SPEECH);
}

function currentOptions({ rejectedVoice, client, tts }: Reading): UtteranceOptions {
  const settings = useSpeechSettingsStore.getState();
  const { piper, device } = resolveReadAloudVoice(settings.voiceId, client ? tts : null);
  if (piper) return { rate: settings.rate, pitch: settings.pitch, volume: settings.volume, voice: `${PIPER_VOICE_PREFIX}${piper}` };
  return utteranceOptions({ ...settings, voiceId: device === rejectedVoice ? null : device });
}

function recover(target: Reading, failed: Batch, message: string): void {
  if (isPiper(failed.options) && speechModule) target.tts = null;
  else if (failed.options.voice && !isPiper(failed.options)) target.rejectedVoice = failed.options.voice;
  else return fail(target.id, message);
  void readOn(target);
}

function expectStart(target: Reading, current: Batch): void {
  clearTimeout(startTimer);
  startTimer = setTimeout(
    () => {
      if (batch === current) recover(target, current, SPEECH_ERRORS.timeout);
    },
    isPiper(current.options) ? PIPER_START_TIMEOUT_MS : SPEECH_START_TIMEOUT_MS,
  );
}

function say(target: Reading, id: string, text: string, options: UtteranceOptions): Promise<unknown> {
  if (isPiper(options) && target.client) {
    const voice = options.voice!.slice(PIPER_VOICE_PREFIX.length);
    return piperSpeech.speak(target.client, id, text, { voice, rate: options.rate ?? 1, volume: options.volume ?? 1 });
  }
  return speechModule ? speechModule.speak(id, text, options) : Promise.reject(new Error(SPEECH_ERRORS.unavailable));
}

function enqueue(target: Reading, current: Batch): void {
  while (current.next < target.chunks.length && current.next < target.index + SPEECH_LOOKAHEAD) {
    const index = current.next++;
    const base = index === target.index ? target.offset : 0;
    const id = `${idPrefix}${++sequence}`;
    current.utterances.set(id, { index, base });
    say(target, id, target.chunks[index].slice(base), current.options).catch(() => {
      if (batch === current) recover(target, current, SPEECH_ERRORS.failed);
    });
  }
}

/** Reads from the current position, replacing whatever the system was saying. */
async function readOn(target: Reading): Promise<void> {
  silence();
  const current: Batch = { options: currentOptions(target), next: target.index, utterances: new Map() };
  batch = current;
  publishReading(target);
  expectStart(target, current);
  await closing;
  if (!isPiper(current.options)) await whenSpeechReady();
  if (batch !== current) return;
  await holdAudioSession();
  if (batch === current) enqueue(target, current);
}

function locate(id: string) {
  const utterance = batch?.utterances.get(id);
  return reading && batch && utterance ? { target: reading, current: batch, utterance } : null;
}

function moveTo(target: Reading, index: number, offset: number): void {
  target.index = index;
  target.offset = offset < target.chunks[index].length ? offset : 0;
}

function onSpoken(id: string, charIndex: number): void {
  const found = locate(id);
  if (!found) return;
  clearTimeout(startTimer);
  found.target.started = true;
  moveTo(found.target, found.utterance.index, found.utterance.base + charIndex);
  publishReading(found.target);
}

function onDone(id: string): void {
  const found = locate(id);
  if (!found) return;
  const { target, current, utterance } = found;
  current.utterances.delete(id);
  if (utterance.index === target.chunks.length - 1) return finish();
  if (utterance.index >= target.index) {
    moveTo(target, utterance.index + 1, 0);
    expectStart(target, current);
  }
  enqueue(target, current);
}

function onSettingsChange(): void {
  if (!batch) return;
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    if (!reading || !batch) return;
    const { options } = batch;
    const next = currentOptions(reading);
    const same = (["rate", "pitch", "volume", "voice"] as const).every((key) => options[key] === next[key]);
    if (!same) void readOn(reading);
  }, SPEECH_SETTINGS_DEBOUNCE_MS);
}

function connect(): void {
  if (connected) return;
  connected = true;
  piperSpeech.addListener(SPEECH_EVENTS.started, ({ id }) => onSpoken(id, 0));
  piperSpeech.addListener(SPEECH_EVENTS.done, ({ id }) => onDone(id));
  piperSpeech.addListener(SPEECH_EVENTS.error, ({ id }) => {
    const found = locate(id);
    if (found) recover(found.target, found.current, SPEECH_ERRORS.failed);
  });
  useSpeechSettingsStore.subscribe(onSettingsChange);
  if (!speechModule) return;
  speechModule.addListener(SPEECH_EVENTS.started, ({ id }) => onSpoken(id, 0));
  speechModule.addListener(SPEECH_EVENTS.boundary, ({ id, charIndex }) => onSpoken(id, charIndex));
  speechModule.addListener(SPEECH_EVENTS.done, ({ id }) => onDone(id));
  speechModule.addListener(SPEECH_EVENTS.stopped, ({ id }) => {
    if (locate(id)) pause();
  });
  speechModule.addListener(SPEECH_EVENTS.error, ({ id }) => {
    const found = locate(id);
    if (found) recover(found.target, found.current, SPEECH_ERRORS.failed);
  });
}

function toReading(id: string, chunks: string[], client: TesseractClient | null): Reading {
  let length = 0;
  const starts = chunks.map((chunk) => {
    const start = length;
    length += chunk.length;
    return start;
  });
  return { id, chunks, starts, length, index: 0, offset: 0, started: false, paused: false, rejectedVoice: null, client, tts: null };
}

/** The words to read, or the reply as it is written when that fails; null once cancelled. */
async function prepare(id: string, markdown: string, write: SpeechScriptWriter): Promise<string | null> {
  const current = { id, aborter: new AbortController() };
  end({ ...IDLE_SPEECH, activeId: id, status: "loading" });
  preparing = current;
  const script = await write(current.aborter.signal).catch(() => "");
  if (preparing !== current) return null;
  preparing = null;
  return script.trim() ? script : markdown;
}

async function play(id: string, markdown: string, write?: SpeechScriptWriter): Promise<void> {
  const client = speechSource();
  if (!speechModule && !client) return fail(id, SPEECH_ERRORS.unavailable);
  if (useMicrophoneStore.getState().busy) return;
  connect();
  cancelPreparing();
  silence();
  const text = write ? await prepare(id, markdown, write) : markdown;
  if (text === null) return;
  const chunks = toSpeechChunks(text);
  if (chunks.length === 0) return fail(id, SPEECH_ERRORS.empty);
  const target = toReading(id, chunks, client);
  reading = target;
  if (client) {
    publishReading(target);
    const tts = await piperStatus(client);
    if (reading !== target) return;
    target.tts = tts;
    if (target.paused) return;
  }
  await readOn(target);
}

function pause(): void {
  if (preparing) return end(IDLE_SPEECH);
  if (!reading || reading.paused) return;
  silence();
  releaseAudioSession();
  reading.paused = true;
  publishReading(reading);
}

async function continueReading(): Promise<void> {
  if (!reading?.paused || useMicrophoneStore.getState().busy) return;
  reading.paused = false;
  await readOn(reading);
}

function skip(sentences: number): void {
  if (!reading) return;
  const index = Math.max(0, reading.index + sentences);
  if (index >= reading.chunks.length) return end(IDLE_SPEECH);
  moveTo(reading, index, 0);
  if (reading.paused) publishReading(reading);
  else void readOn(reading);
}

async function toggle(id: string, markdown: string, write?: SpeechScriptWriter): Promise<void> {
  if (preparing?.id === id) return end(IDLE_SPEECH);
  if (reading?.id !== id) return play(id, markdown, write);
  if (reading.paused) return continueReading();
  pause();
}

export const isSpeechAvailable = (): boolean => speechModule !== null;

export async function listVoices(): Promise<SpeechVoice[]> {
  if (!speechModule) return [];
  let timer: Timer | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(reject, VOICES_TIMEOUT_MS);
  });
  try {
    const voices = await Promise.race([speechModule.getVoices(), timeout]);
    return toSpeechVoices(voices, Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const speechPlayer: SpeechPlayer = {
  play,
  toggle,
  pause,
  resume: () => void continueReading(),
  stop: () => end(IDLE_SPEECH),
  skip,
};
