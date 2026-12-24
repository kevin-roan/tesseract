import type { SpeechVoice } from "../types";

const normalize = (tag: string) => tag.replace(/_/g, "-");
const languageOf = (tag: string) => normalize(tag).split("-")[0]!.toLowerCase();

export const deviceLocale = (): string => Intl.DateTimeFormat().resolvedOptions().locale;

export const voiceLanguage = (voice: SpeechVoice): string => normalize(voice.language);

/** The device's own region first, then its language, then the rest by language; better voices lead each group. */
export function sortVoices(voices: readonly SpeechVoice[], locale: string): SpeechVoice[] {
  const rank = (voice: SpeechVoice) => {
    if (voiceLanguage(voice).toLowerCase() === normalize(locale).toLowerCase()) return 0;
    return languageOf(voice.language) === languageOf(locale) ? 1 : 2;
  };
  return [...voices].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      voiceLanguage(a).localeCompare(voiceLanguage(b)) ||
      Number(b.enhanced) - Number(a.enhanced) ||
      a.name.localeCompare(b.name),
  );
}

/** Voices in the device's language, plus the chosen one; every voice when the device has none in its language. */
export function deviceVoices(voices: readonly SpeechVoice[], locale: string, selectedId: string | null): SpeechVoice[] {
  const matches = (voice: SpeechVoice) => languageOf(voice.language) === languageOf(locale);
  if (!voices.some(matches)) return [...voices];
  return voices.filter((voice) => matches(voice) || voice.id === selectedId);
}
