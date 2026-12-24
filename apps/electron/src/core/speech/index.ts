import type { SpeechRequest, SpeechVoice } from "../../shared/contracts/speech";
import { clampSpeechRate } from "../../shared/speech";
import { commandError, runCommand } from "../process";
import { ESPEAK_COMMANDS, ESPEAK_FALLBACK_VOICE, ESPEAK_WORDS_PER_MINUTE, WAV_HEADER_BYTES } from "./constants";
import { SPEECH_ERRORS } from "./labels";

export interface Synthesizer {
  voices(): Promise<SpeechVoice[]>;
  synthesize(request: SpeechRequest): Promise<Uint8Array<ArrayBuffer>>;
}

interface Installed {
  command: string;
  voices: SpeechVoice[];
}

/** Rows of `espeak-ng --voices`: priority, language, age/gender, name, file, other languages. */
export function parseEspeakVoices(output: string): SpeechVoice[] {
  const voices = new Map<string, SpeechVoice>();
  for (const line of output.split(/\r?\n/).slice(1)) {
    const [, language, , name, file] = line.trim().split(/\s+/);
    if (!language || !name || !file || file.startsWith("!v") || file.startsWith("mb/") || voices.has(language)) continue;
    voices.set(language, { id: language, name: name.replaceAll("_", " "), language });
  }
  return [...voices.values()];
}

export function pickVoice(voices: readonly SpeechVoice[], voiceId: string, locale: string): string {
  const wanted = locale.toLowerCase().replaceAll("_", "-");
  const language = wanted.split("-")[0] ?? "";
  const match =
    voices.find((voice) => voice.id === voiceId) ??
    voices.find((voice) => voice.language.toLowerCase() === wanted) ??
    voices.find((voice) => voice.language.toLowerCase().split("-")[0] === language);
  return match?.id ?? ESPEAK_FALLBACK_VOICE;
}

/** eSpeak streams to stdout without knowing the length, so its header claims two gigabytes. */
export function fixWavSizes(wav: Buffer<ArrayBuffer>): Buffer<ArrayBuffer> {
  if (wav.length < WAV_HEADER_BYTES) return wav;
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.writeUInt32LE(wav.length - WAV_HEADER_BYTES, WAV_HEADER_BYTES - 4);
  return wav;
}

async function findInstalled(): Promise<Installed | null> {
  for (const command of ESPEAK_COMMANDS) {
    const result = await runCommand(command, ["--voices"]);
    if (result.code === 0) return { command, voices: parseEspeakVoices(result.stdout) };
  }
  return null;
}

export function createSynthesizer(locale: () => string): Synthesizer {
  let known: Installed | null = null;
  const installed = async () => {
    known ??= await findInstalled();
    if (!known) throw new Error(SPEECH_ERRORS.missing);
    return known;
  };
  return {
    voices: async () => (await installed()).voices,
    synthesize: async ({ text, rate, voiceId }) => {
      const { command, voices } = await installed();
      const speed = Math.round(ESPEAK_WORDS_PER_MINUTE * clampSpeechRate(rate));
      const args = ["--stdin", "--stdout", "-b", "1", "-s", String(speed), "-v", pickVoice(voices, voiceId, locale())];
      const result = await runCommand(command, args, { input: text, encoding: "latin1" });
      if (result.code !== 0 || !result.stdout) throw new Error(commandError(command, [], result));
      return fixWavSizes(Buffer.from(result.stdout, "latin1"));
    },
  };
}
