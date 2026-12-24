import type { SpeechVoice } from "../../../shared/contracts/speech";
import type { ChoiceOption } from "../../components/ChoiceDropdown";

const normalize = (tag: string) => tag.replaceAll("_", "-").toLowerCase();
const languageOf = (tag: string) => normalize(tag).split("-")[0];

/** The system's region first, then its language, then the rest by language. */
export function sortVoices(voices: readonly SpeechVoice[], locale: string): SpeechVoice[] {
  const rank = ({ language }: SpeechVoice) => (normalize(language) === normalize(locale) ? 0 : languageOf(language) === languageOf(locale) ? 1 : 2);
  return [...voices].sort((a, b) => rank(a) - rank(b) || a.language.localeCompare(b.language) || a.name.localeCompare(b.name));
}

export function voiceOptions(voices: readonly SpeechVoice[], defaultLabel: string): ChoiceOption[] {
  return [{ id: "", label: defaultLabel }, ...voices.map(({ id, name, language }) => ({ id, label: `${name} · ${language}` }))];
}
