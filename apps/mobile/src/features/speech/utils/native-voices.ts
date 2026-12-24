import type { SpeechVoice } from "../types";

export type NativeVoice = { identifier: string; name: string; quality: string; language: string };

const ANDROID_VOICE = /^[a-z]{2,3}(?:[-_][a-z\d]{2,4})?[-_]x[-_](.+?)(?:[-_](local|network))?$/i;

const languageOf = (locale: string) => locale.split("-")[0].toLowerCase();

/** Android only has ids such as `en-us-x-iob-local`. */
function readableName(id: string, language: string): string {
  const [, code, source] = ANDROID_VOICE.exec(id) ?? [];
  if (code) {
    const [voice, ...details] = code.split(/[#_]/);
    return `Voice ${[voice.toUpperCase(), ...details].join(" ")}${source?.toLowerCase() === "network" ? " (online)" : ""}`;
  }
  const own = id.toLowerCase().replace(/_/g, "-").startsWith(`${language.toLowerCase()}-`) ? id.slice(language.length + 1) : id;
  return own.toLowerCase() === "language" ? "Standard voice" : `Voice ${own}`;
}

function toSpeechVoice({ identifier, name, quality, language }: NativeVoice): SpeechVoice {
  const locale = (language ?? "").replace(/_/g, "-");
  return {
    id: identifier,
    name: name && name !== identifier ? name : readableName(identifier, locale),
    language: locale,
    enhanced: quality === "Enhanced" || identifier.includes(".premium."),
  };
}

/** Same-named voices get a number, so they can be told apart. */
function numberDuplicates(voices: SpeechVoice[]): SpeechVoice[] {
  const seen = new Map<string, number>();
  return voices.map((voice) => {
    const key = `${voice.language}|${voice.name}|${voice.enhanced}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count === 1 ? voice : { ...voice, name: `${voice.name} ${count}` };
  });
}

export function toSpeechVoices(native: NativeVoice[], deviceLocale: string): SpeechVoice[] {
  const locale = deviceLocale.replace(/_/g, "-");
  const rank = ({ language }: SpeechVoice) => (language === locale ? 0 : languageOf(language) === languageOf(locale) ? 1 : 2);
  const unique = new Map(native.filter(({ identifier }) => identifier).map((voice) => [voice.identifier, toSpeechVoice(voice)]));
  const sorted = [...unique.values()].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.language.localeCompare(b.language) ||
      Number(b.enhanced) - Number(a.enhanced) ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id),
  );
  return numberDuplicates(sorted);
}
