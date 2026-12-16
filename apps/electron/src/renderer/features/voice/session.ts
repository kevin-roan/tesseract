import { create } from "zustand";
import { describeError } from "../../app/connection";
import { VOICE } from "./constants";
import { VOICE_LABELS } from "./labels";
import { pushLevel } from "./levels";
import { startRecording, type RecordedClip, type Recording } from "./recorder";

export type VoicePhase = "idle" | "starting" | "recording" | "transcribing" | "failed";

export interface VoiceTranscript {
  text: string;
  fallbackReason: string | null;
}

/** What the session needs from the app: the controller API, a place for text with no composer, and toasts. */
export interface VoiceBackend {
  upload(clip: RecordedClip): Promise<string>;
  transcribe(uploadId: string): Promise<VoiceTranscript>;
  openComposer(): void;
  deliver(text: string): void;
  notify(message: string): void;
}

export interface VoiceState {
  phase: VoicePhase;
  levels: number[];
  elapsedMs: number;
  error: string | null;
  /** Composer ids that take dictated text; the last one is active. */
  targets: string[];
}

const INITIAL: VoiceState = { phase: "idle", levels: [], elapsedMs: 0, error: null, targets: [] };

export const useVoiceStore = create<VoiceState>(() => INITIAL);

const set = useVoiceStore.setState;
const get = useVoiceStore.getState;

let backend: VoiceBackend | null = null;
let recording: Recording | null = null;
let finishWhenStarted = false;
let pending: (RecordedClip & { uploadId: string | null }) | null = null;
const inserters = new Map<string, (text: string) => void>();

export const recorderApi = { start: startRecording };

export function setVoiceBackend(next: VoiceBackend): () => void {
  backend = next;
  return () => {
    if (backend === next) backend = null;
  };
}

export function activeVoiceTarget(state: VoiceState = get()): string | null {
  return state.targets[state.targets.length - 1] ?? null;
}

export function registerVoiceTarget(id: string, insert: (text: string) => void): () => void {
  inserters.set(id, insert);
  set((state) => ({ targets: [...state.targets.filter((target) => target !== id), id] }));
  return () => {
    inserters.delete(id);
    set((state) => ({ targets: state.targets.filter((target) => target !== id) }));
  };
}

export function focusVoiceTarget(id: string): void {
  if (!inserters.has(id) || activeVoiceTarget() === id) return;
  set((state) => ({ targets: [...state.targets.filter((target) => target !== id), id] }));
}

function microphoneError(cause: unknown): string {
  const name = cause instanceof DOMException ? cause.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return VOICE_LABELS.denied;
  if (name === "NotFoundError" || name === "OverconstrainedError") return VOICE_LABELS.noMicrophone;
  return describeError(cause);
}

export async function startVoice(): Promise<void> {
  if (get().phase !== "idle" && get().phase !== "failed") return;
  if (!activeVoiceTarget()) backend?.openComposer();
  pending = null;
  finishWhenStarted = false;
  set({ phase: "starting", levels: [], elapsedMs: 0, error: null });
  try {
    const started = await recorderApi.start((level, elapsedMs) => {
      set((state) => ({ levels: pushLevel(state.levels, level, VOICE.levelCount), elapsedMs }));
      if (elapsedMs >= VOICE.maxRecordingMs) void finishVoice();
    });
    if (get().phase !== "starting") {
      started.cancel();
      return;
    }
    recording = started;
    set({ phase: "recording" });
    if (finishWhenStarted) await finishVoice();
  } catch (cause) {
    const message = microphoneError(cause);
    set({ phase: "idle", error: message });
    backend?.notify(message);
  }
}

export async function finishVoice(): Promise<void> {
  if (get().phase === "starting") {
    finishWhenStarted = true;
    return;
  }
  const current = recording;
  if (!current || get().phase !== "recording") return;
  recording = null;
  set({ phase: "transcribing" });
  try {
    const clip = await current.stop();
    if (clip.durationMs < VOICE.minRecordingMs || clip.blob.size === 0) {
      set({ phase: "idle" });
      return;
    }
    pending = { ...clip, uploadId: null };
    await transcribePending();
  } catch (cause) {
    set({ phase: pending ? "failed" : "idle", error: describeError(cause) });
  }
}

async function transcribePending(): Promise<void> {
  const clip = pending;
  if (!clip) return;
  set({ phase: "transcribing", error: null, elapsedMs: clip.durationMs });
  try {
    if (!backend) throw new Error(VOICE_LABELS.offline);
    clip.uploadId ??= await backend.upload(clip);
    const result = await backend.transcribe(clip.uploadId);
    const text = result.text.trim();
    if (!text) throw new Error(VOICE_LABELS.noSpeech);
    if (pending !== clip) return;
    pending = null;
    set({ phase: "idle", error: null });
    const target = activeVoiceTarget();
    const insert = target ? inserters.get(target) : undefined;
    if (insert) insert(text);
    else backend.deliver(text);
    if (result.fallbackReason) backend.notify(VOICE_LABELS.fallback(result.fallbackReason));
  } catch (cause) {
    if (pending === clip) set({ phase: "failed", error: describeError(cause) });
  }
}

export function cancelVoice(): void {
  finishWhenStarted = false;
  recording?.cancel();
  recording = null;
  pending = null;
  set({ phase: "idle", error: null, levels: [], elapsedMs: 0 });
}

export function retryVoice(): void {
  if (get().phase === "failed" && pending) void transcribePending();
}

export function toggleVoice(): void {
  const { phase } = get();
  if (phase === "recording" || phase === "starting") void finishVoice();
  else if (phase === "idle" || phase === "failed") void startVoice();
}

export function resetVoice(): void {
  cancelVoice();
  inserters.clear();
  set(INITIAL);
}
