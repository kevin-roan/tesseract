import { create } from "zustand";
import { SPEECH_RATE } from "../../../shared/speech";
import { describeError } from "../../app/connection";
import { speechApi } from "./engine";
import { SPEECH_LABELS } from "./labels";
import { toSentences } from "./speakable";
import type { SpeechOptions, SpeechStatus } from "./types";

export interface SpeechState {
  /** The reply being read, or the one that couldn't be. */
  activeId: string | null;
  status: SpeechStatus;
  sentences: readonly string[];
  index: number;
  error: string | null;
}

const IDLE: SpeechState = { activeId: null, status: "idle", sentences: [], index: 0, error: null };

/** Written only by this module. One reading per window. */
export const useSpeechStore = create<SpeechState>(() => IDLE);

const set = useSpeechStore.setState;
const get = useSpeechStore.getState;

let options: SpeechOptions = { rate: SPEECH_RATE.default, voiceId: "" };
let voicing: AbortController | null = null;

function silence(): void {
  voicing?.abort();
  voicing = null;
}

async function readOn(): Promise<void> {
  silence();
  const current = new AbortController();
  const { signal } = current;
  voicing = current;
  set({ status: "loading", error: null });
  try {
    while (get().index < get().sentences.length) {
      const { sentences, index } = get();
      await speechApi.engine.speak(sentences[index] ?? "", options, signal, () => {
        if (!signal.aborted) set({ status: "speaking" });
      });
      if (signal.aborted) return;
      set({ index: index + 1 });
    }
    stopSpeech();
  } catch (cause) {
    if (signal.aborted) return;
    voicing = null;
    set({ ...IDLE, activeId: get().activeId, error: describeError(cause) });
  }
}

export function playSpeech(id: string, markdown: string): void {
  silence();
  const sentences = toSentences(markdown);
  if (sentences.length === 0) {
    set({ ...IDLE, activeId: id, error: SPEECH_LABELS.empty });
    return;
  }
  set({ ...IDLE, activeId: id, sentences });
  void readOn();
}

export function pauseSpeech(): void {
  const { status } = get();
  if (status !== "loading" && status !== "speaking") return;
  silence();
  set({ status: "paused" });
}

/** Starts again from the sentence it was paused in. */
export function resumeSpeech(): void {
  if (get().status === "paused") void readOn();
}

export function stopSpeech(): void {
  silence();
  set(IDLE);
}

export function toggleSpeech(id: string, markdown: string): void {
  const { activeId, status } = get();
  if (activeId !== id || status === "idle") playSpeech(id, markdown);
  else if (status === "paused") resumeSpeech();
  else pauseSpeech();
}

export function skipSpeech(sentences: number): void {
  const { status, index, sentences: all } = get();
  if (status === "idle") return;
  const next = Math.max(0, index + sentences);
  if (next >= all.length) {
    stopSpeech();
    return;
  }
  set({ index: next });
  if (status !== "paused") void readOn();
}

/** New options apply at once: the sentence being read starts over. */
export function configureSpeech(next: SpeechOptions): void {
  if (next.rate === options.rate && next.voiceId === options.voiceId) return;
  options = next;
  const { status } = get();
  if (status === "loading" || status === "speaking") void readOn();
}

export function clearSpeechError(): void {
  if (get().error !== null) set(IDLE);
}
