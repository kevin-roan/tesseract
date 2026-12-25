import { ipc } from "../../../lib/ipc";
import type { SpeechEngine } from "../types";
import { playWav } from "./play";

/** The main process turns each sentence into a WAV file, played here. */
export const systemEngine: SpeechEngine = {
  voices: () => ipc.speech.voices(),
  speak: async (text, options, signal, onStart) => playWav(await ipc.speech.synthesize({ text, ...options }), signal, onStart),
};
