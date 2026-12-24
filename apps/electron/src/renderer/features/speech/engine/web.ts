import { SPEECH_START_TIMEOUT_MS, VOICES_TIMEOUT_MS } from "../constants";
import { SPEECH_LABELS } from "../labels";
import type { SpeechEngine } from "../types";

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const ready = speechSynthesis.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener("voiceschanged", finish);
      resolve(speechSynthesis.getVoices());
    };
    const timer = setTimeout(finish, VOICES_TIMEOUT_MS);
    speechSynthesis.addEventListener("voiceschanged", finish);
  });
}

/** The voices of macOS and Windows, through Chromium. */
export const webEngine: SpeechEngine = {
  voices: async () => (await loadVoices()).map(({ voiceURI, name, lang }) => ({ id: voiceURI, name, language: lang })),
  speak: async (text, { rate, voiceId }, signal, onStart) => {
    const voices = await loadVoices();
    if (signal.aborted) return;
    if (voices.length === 0) throw new Error(SPEECH_LABELS.unavailable);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.voice = voices.find((voice) => voice.voiceURI === voiceId) ?? null;
    await new Promise<void>((resolve, reject) => {
      const settle = (error?: string) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        if (error) reject(new Error(error));
        else resolve();
      };
      const abort = () => {
        settle();
        speechSynthesis.cancel();
      };
      const timer = setTimeout(() => {
        settle(SPEECH_LABELS.timeout);
        speechSynthesis.cancel();
      }, SPEECH_START_TIMEOUT_MS);
      utterance.onstart = () => {
        clearTimeout(timer);
        onStart();
      };
      utterance.onend = () => settle();
      utterance.onerror = () => settle(SPEECH_LABELS.engineFailed);
      signal.addEventListener("abort", abort);
      speechSynthesis.speak(utterance);
    });
  },
};
