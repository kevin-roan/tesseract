import { requireOptionalNativeModule } from "expo";
import type { SpeechOptions } from "expo-speech";
import { Platform } from "react-native";

import type { SpeechSettings } from "../types";
import { IOS_FAST_RATE_FACTOR, type SPEECH_EVENTS } from "../utils/engine-constants";
import type { NativeVoice } from "../utils/native-voices";

export type UtteranceOptions = Pick<SpeechOptions, "rate" | "pitch" | "volume" | "voice">;
export type UtteranceEvent = { id: string };
export type BoundaryEvent = UtteranceEvent & { charIndex: number; charLength: number };

type EventName = (typeof SPEECH_EVENTS)[keyof typeof SPEECH_EVENTS];

type SpeechModule = {
  speak: (id: string, text: string, options: UtteranceOptions) => Promise<void>;
  stop: () => Promise<void>;
  getVoices: () => Promise<NativeVoice[]>;
  addListener: (name: EventName, listener: (event: BoundaryEvent) => void) => { remove: () => void };
};

/** Looked up by name: importing the package's own module throws on builds made before it was added. */
export const speechModule = requireOptionalNativeModule<SpeechModule>("ExpoSpeech");

const nativeRate = (rate: number) => (Platform.OS === "ios" && rate > 1 ? 1 + (rate - 1) * IOS_FAST_RATE_FACTOR : rate);

export const utteranceOptions = ({ rate, pitch, volume, voiceId }: SpeechSettings): UtteranceOptions => ({
  rate: nativeRate(rate),
  pitch,
  volume,
  ...(voiceId ? { voice: voiceId } : {}),
});

let ready: Promise<unknown> | null = null;

/**
 * Until Android's engine is up, `stop` leaves waiting sentences to be read later. Only `getVoices`
 * tells when it is.
 */
export function whenSpeechReady(): Promise<unknown> {
  if (Platform.OS !== "android" || !speechModule) return Promise.resolve();
  ready ??= speechModule.getVoices().catch(() => undefined);
  return ready;
}
