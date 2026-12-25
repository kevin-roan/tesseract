import { SPEECH_LABELS } from "../labels";

/** Resolves once the WAV file was played, or right away when aborted. */
export async function playWav(wav: ArrayBuffer | Uint8Array, signal: AbortSignal, onStart: () => void): Promise<void> {
  if (signal.aborted) return;
  const url = URL.createObjectURL(new Blob([new Uint8Array(wav)], { type: "audio/wav" }));
  const audio = new Audio(url);
  try {
    await new Promise<void>((resolve, reject) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
      audio.onplaying = onStart;
      audio.onended = () => resolve();
      audio.onerror = () => reject(new Error(SPEECH_LABELS.engineFailed));
      audio.play().catch(reject);
    });
  } finally {
    audio.pause();
    URL.revokeObjectURL(url);
  }
}
