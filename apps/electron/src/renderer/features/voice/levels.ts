import { VOICE } from "./constants";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function levelFromRms(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return VOICE.minLevel;
  return clamp(Math.sqrt(rms / VOICE.fullScaleRms), VOICE.minLevel, 1);
}

export function rmsOf(samples: ArrayLike<number>): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const centered = ((samples[index] ?? 128) - 128) / 128;
    sum += centered * centered;
  }
  return Math.sqrt(sum / samples.length);
}

export function pushLevel(levels: readonly number[], level: number, max: number): number[] {
  const next = [...levels, level];
  return next.length > max ? next.slice(next.length - max) : next;
}

export function padLevels(levels: readonly number[], count: number): number[] {
  if (levels.length >= count) return levels.slice(levels.length - count);
  return [...Array.from({ length: count - levels.length }, () => VOICE.minLevel), ...levels];
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function dashCapacity(height: number, dash: number, gap: number): number {
  const fits = Math.max(1, Math.floor((height + gap) / (dash + gap)));
  return fits % 2 === 0 ? fits - 1 : fits;
}

export function dashRows(level: number, capacity: number): number {
  return 1 + 2 * Math.round((clamp(level, 0, 1) * (capacity - 1)) / 2);
}

export function dashSpan(rows: number, dash: number, gap: number): number {
  return rows * (dash + gap) - gap;
}

export function baseMimeType(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function pickMimeType(supported: (type: string) => boolean, candidates: readonly string[] = VOICE.mimeTypes): string | null {
  return candidates.find((type) => supported(type)) ?? null;
}

export function voiceFileName(mimeType: string, now: Date = new Date()): string {
  const extension = VOICE.extensions[baseMimeType(mimeType)] ?? "webm";
  return `${VOICE.filePrefix}-${now.toISOString().replace(/[:.]/g, "-")}.${extension}`;
}

/** Appends dictated text to a draft, on its own word boundary. */
export function appendTranscript(draft: string, text: string): string {
  const spoken = text.trim();
  if (!spoken) return draft;
  if (!draft.trim()) return spoken;
  return /\s$/.test(draft) ? `${draft}${spoken}` : `${draft} ${spoken}`;
}
