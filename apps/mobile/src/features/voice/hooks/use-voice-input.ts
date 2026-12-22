import { useCallback } from "react";

import { useSttProvider } from "@/features/settings/hooks/use-stt-provider";

import type { DictationTranscript, VoicePhase } from "../types";
import { useDictation } from "./use-dictation";
import { useVoiceMessage, type VoiceNote } from "./use-voice-message";

type VoiceInputOptions = {
  onNote: (note: VoiceNote) => Promise<unknown>;
  onDictated: (text: string) => void;
};

/** The composer's mic: live dictation on the device, or a recording the computer transcribes. */
export function useVoiceInput({ onNote, onDictated }: VoiceInputOptions) {
  const engine = useSttProvider();
  const message = useVoiceMessage({ onReady: onNote });
  const dictation = useDictation({ onFinished: onDictated });
  const dictating = dictation.active || (engine === "apple" && !message.active);
  const source = dictating ? dictation : message;

  const { clearError: clearMessageError } = message;
  const { clearError: clearDictationError } = dictation;
  const clearError = useCallback(() => {
    clearMessageError();
    clearDictationError();
  }, [clearMessageError, clearDictationError]);

  return {
    phase: source.phase as VoicePhase,
    active: source.active,
    levels: source.levels,
    elapsedLabel: source.elapsedLabel,
    error: source.error,
    start: source.start,
    stop: source.stop,
    cancel: source.cancel,
    transcript: (dictating ? dictation.transcript : null) as DictationTranscript | null,
    fallback: message.fallback,
    dismissFallback: message.dismissFallback,
    retry: message.retry,
    discard: message.discard,
    clearError,
  };
}
