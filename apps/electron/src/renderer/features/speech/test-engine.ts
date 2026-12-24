import type { SpeechEngine, SpeechOptions } from "./types";

export interface SpokenSentence {
  text: string;
  options: SpeechOptions;
  signal: AbortSignal;
  finish(): void;
  fail(message: string): void;
}

/** An engine that speaks until the test says it is done. */
export function createTestEngine() {
  const spoken: SpokenSentence[] = [];
  const engine: SpeechEngine = {
    voices: () => Promise.resolve([]),
    speak: (text, options, signal, onStart) =>
      new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => resolve());
        spoken.push({ text, options, signal, finish: resolve, fail: (message) => reject(new Error(message)) });
        onStart();
      }),
  };
  return { engine, spoken, last: () => spoken[spoken.length - 1]! };
}
