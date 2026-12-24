import { requireOptionalNativeModule } from "expo";
import { setAudioModeAsync } from "expo-audio";
import type { ExpoSpeechRecognitionModule } from "expo-speech-recognition";
import { Platform } from "react-native";

import { speechPlayer } from "@/features/speech/services/speech-player";
import { setMicrophoneBusy } from "@/features/speech/store/microphone-store";

import type { DictationTranscript } from "../types";
import { DICTATION_COPY, DICTATION_SETTLE_MS, EMPTY_TRANSCRIPT, RECORDER_POLL_MS } from "../utils/constants";
import { applyResult, dictationError, pickLocale, transcriptText, volumeToLevel } from "../utils/dictation";

export type DictationResult = { text: string; error: string | null };

type DictationHandlers = {
  onTranscript: (transcript: DictationTranscript) => void;
  onLevel: (level: number) => void;
  onEnd: (result: DictationResult) => void;
};

export type DictationSession = {
  /** Stops listening; `onEnd` follows once the last words are in. */
  stop: () => void;
  /** Drops the session without calling back. */
  cancel: () => void;
};

/** Looked up by name: importing the package's own module throws on builds made before it was added. */
const native =
  Platform.OS === "ios" ? requireOptionalNativeModule<typeof ExpoSpeechRecognitionModule>("ExpoSpeechRecognition") : null;

/** The recognizer and the audio session are shared, so a new session waits for the last one to let go. */
let closing: Promise<void> = Promise.resolve();

export const isDictationAvailable = (): boolean => native !== null;

export async function requestDictationPermission(): Promise<boolean> {
  if (!native) return false;
  return (await native.requestPermissionsAsync()).granted;
}

export async function startDictation({ onTranscript, onLevel, onEnd }: DictationHandlers): Promise<DictationSession> {
  if (!native) throw new Error(DICTATION_COPY.unavailable);
  speechPlayer.stop();
  await closing;
  const { locales } = await native.getSupportedLocales({});
  const lang = pickLocale(Intl.DateTimeFormat().resolvedOptions().locale, locales);

  let transcript = EMPTY_TRANSCRIPT;
  let error: string | null = null;
  let cancelled = false;
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let release = () => {};
  closing = new Promise((resolve) => {
    release = resolve;
  });

  const settle = () => {
    if (settled) return;
    settled = true;
    if (timer) clearTimeout(timer);
    subscriptions.forEach((subscription) => subscription.remove());
    setMicrophoneBusy(false);
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })
      .catch(() => undefined)
      .then(release);
    if (!cancelled) onEnd({ text: transcriptText(transcript), error });
  };

  /** Not every native failure is followed by an end event. */
  const settleSoon = () => {
    timer ??= setTimeout(() => {
      native.abort();
      settle();
    }, DICTATION_SETTLE_MS);
  };

  setMicrophoneBusy(true);
  const subscriptions = [
    native.addListener("result", (event) => {
      if (cancelled) return;
      transcript = applyResult(transcript, event);
      onTranscript(transcript);
    }),
    native.addListener("volumechange", ({ value }) => {
      if (!cancelled) onLevel(volumeToLevel(value));
    }),
    native.addListener("error", (event) => {
      error ??= dictationError(event.error, event.message, transcriptText(transcript).length > 0);
      settleSoon();
    }),
    native.addListener("end", settle),
  ];

  try {
    native.start({
      lang,
      continuous: true,
      interimResults: true,
      addsPunctuation: true,
      requiresOnDeviceRecognition: true,
      iosTaskHint: "dictation",
      volumeChangeEventOptions: { enabled: true, intervalMillis: RECORDER_POLL_MS },
    });
  } catch (cause) {
    cancelled = true;
    settle();
    throw cause;
  }

  return {
    stop: () => {
      if (settled) return;
      native.stop();
      settleSoon();
    },
    cancel: () => {
      if (settled) return;
      cancelled = true;
      native.abort();
      settleSoon();
    },
  };
}
