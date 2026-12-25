import { create } from "zustand";
import { SPEECH_RATE } from "../../../shared/speech";
import { describeError } from "../../app/connection";
import { speechApi } from "./engine";
import { SPEECH_LABELS } from "./labels";
import { toSentences } from "./speakable";
import type { SpeechOptions, SpeechScriptWriter, SpeechSource, SpeechStatus, SpokenReply } from "./types";

export interface SpeechState {
  /** The reply being read, or the one that couldn't be. */
  activeId: string | null;
  /** Null for anything but a chat's reply. */
  source: SpeechSource | null;
  /** No view shows the reply, so the window's own player does. */
  background: boolean;
  status: SpeechStatus;
  sentences: readonly string[];
  index: number;
  error: string | null;
}

const IDLE: SpeechState = { activeId: null, source: null, background: false, status: "idle", sentences: [], index: 0, error: null };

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

/** The reply stays known, so whoever shows it can say what went wrong. */
function fail(error: string): void {
  const { activeId, source, background } = get();
  voicing = null;
  set({ ...IDLE, activeId, source, background, error });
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
      const next = sentences[index + 1];
      await speechApi.engine.speak(sentences[index] ?? "", options, signal, () => {
        if (signal.aborted) return;
        set({ status: "speaking" });
        if (next) speechApi.engine.prefetch?.(next, options);
      });
      if (signal.aborted) return;
      set({ index: index + 1 });
    }
    stopSpeech();
  } catch (cause) {
    if (signal.aborted) return;
    fail(describeError(cause));
  }
}

function begin(markdown: string): void {
  const sentences = toSentences(markdown);
  if (sentences.length === 0) {
    fail(SPEECH_LABELS.empty);
    return;
  }
  set({ sentences, index: 0 });
  void readOn();
}

/** Waits for what to say, or reads the reply as it is written when that fails. */
async function prepare(markdown: string, write: SpeechScriptWriter): Promise<void> {
  const { signal } = (voicing = new AbortController());
  set({ status: "preparing" });
  const script = await write(signal).catch(() => null);
  if (!signal.aborted) begin(script?.trim() ? script : markdown);
}

/** Reads `markdown`, or what `reply` makes of it. */
export function playSpeech(id: string, markdown: string, reply?: SpokenReply): void {
  silence();
  set({ ...IDLE, activeId: id, source: reply?.source ?? null });
  if (reply && toSentences(markdown).length > 0) void prepare(markdown, reply.write);
  else begin(markdown);
}

export function pauseSpeech(): void {
  const { status } = get();
  if (status === "preparing") stopSpeech();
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

export function toggleSpeech(id: string, markdown: string, reply?: SpokenReply): void {
  const { activeId, status } = get();
  if (activeId !== id || status === "idle") playSpeech(id, markdown, reply);
  else if (status === "paused") resumeSpeech();
  else pauseSpeech();
}

export function skipSpeech(sentences: number): void {
  const { status, index, sentences: all } = get();
  if (status === "idle" || status === "preparing") return;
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

export function setSpeechInBackground(background: boolean): void {
  if (get().background !== background) set({ background });
}

export function clearSpeechError(): void {
  if (get().error !== null) set(IDLE);
}
