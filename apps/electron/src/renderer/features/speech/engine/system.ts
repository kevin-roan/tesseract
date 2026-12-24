import { ipc } from "../../../lib/ipc";
import { SPEECH_LABELS } from "../labels";
import type { SpeechEngine } from "../types";

/** The main process turns each sentence into a WAV file, played here. */
export const systemEngine: SpeechEngine = {
  voices: () => ipc.speech.voices(),
  speak: async (text, options, signal, onStart) => {
    const wav = await ipc.speech.synthesize({ text, ...options });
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
  },
};
