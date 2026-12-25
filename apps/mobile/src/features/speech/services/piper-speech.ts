import type { TesseractClient } from "@tesseract/client";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";

import { PIPER_SYNTHESIS_TIMEOUT_MS, SPEECH_EVENTS } from "../utils/engine-constants";

export type PiperOptions = { voice: string; rate: number; volume: number };

type Event = "started" | "done" | "error";
type Listener = (event: { id: string }) => void;
type Clip = { id: string; volume: number; file: Promise<File> };

const listeners = new Map<string, Listener>();
let queue: Clip[] = [];
let playing: { player: AudioPlayer; remove: () => void; file: File } | null = null;
let starting = false;
let aborter = new AbortController();
let last: Promise<unknown> = Promise.resolve();

const emit = (event: Event, id: string) => listeners.get(SPEECH_EVENTS[event])?.({ id });

function discard(file: File): void {
  try {
    file.delete();
  } catch {
    // Already gone; the cache is the system's to clear anyway.
  }
}

async function synthesize(client: TesseractClient, id: string, text: string, { voice, rate }: PiperOptions, signal: AbortSignal) {
  const wav = await client.synthesizeSpeech({ voice, text, rate }, { signal, timeoutMs: PIPER_SYNTHESIS_TIMEOUT_MS });
  const file = new File(Paths.cache, `${id}.wav`);
  file.create({ overwrite: true });
  file.write(new Uint8Array(wav));
  if (signal.aborted) discard(file);
  return file;
}

function release(): void {
  if (!playing) return;
  playing.remove();
  playing.player.remove();
  discard(playing.file);
  playing = null;
}

async function playNext(): Promise<void> {
  const clip = queue[0];
  if (!clip || playing || starting) return;
  const { signal } = aborter;
  starting = true;
  try {
    const file = await clip.file;
    if (signal.aborted) return;
    const player = createAudioPlayer(file.uri);
    let started = false;
    const subscription = player.addListener("playbackStatusUpdate", (status) => {
      if (signal.aborted) return;
      if (status.playing && !started) {
        started = true;
        emit("started", clip.id);
      }
      if (!status.didJustFinish) return;
      release();
      queue.shift();
      emit("done", clip.id);
      void playNext();
    });
    playing = { player, remove: () => subscription.remove(), file };
    player.volume = clip.volume;
    player.play();
  } catch {
    if (!signal.aborted) emit("error", clip.id);
  } finally {
    if (!signal.aborted) starting = false;
  }
}

/** Piper voices behind the same calls and events as the device's speech engine. */
export const piperSpeech = {
  addListener(name: string, listener: Listener) {
    listeners.set(name, listener);
  },
  /** Sentences are fetched in order as soon as they are queued, so the next is ready in time. */
  speak(client: TesseractClient, id: string, text: string, options: PiperOptions): Promise<unknown> {
    const { signal } = aborter;
    const file = last.then(() => synthesize(client, id, text, options, signal));
    last = file.catch(() => undefined);
    queue.push({ id, volume: options.volume, file });
    void playNext();
    return file;
  },
  stop(): Promise<void> {
    aborter.abort();
    aborter = new AbortController();
    for (const { file } of queue) void file.then(discard, () => undefined);
    release();
    queue = [];
    starting = false;
    last = Promise.resolve();
    return Promise.resolve();
  },
};
