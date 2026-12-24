import { useCallback } from "react";

import { isSpeechAvailable, speechPlayer } from "../services/speech-player";
import { useMicrophoneStore } from "../store/microphone-store";
import { useSpeechStore } from "../store/speech-store";

export function useReplySpeech(id: string, text: string) {
  const status = useSpeechStore((state) => (state.activeId === id ? state.status : "idle"));
  const disabled = useMicrophoneStore((state) => state.busy);
  const press = useCallback(() => {
    if (status === "loading") speechPlayer.stop();
    else void speechPlayer.toggle(id, text);
  }, [id, status, text]);
  return { available: isSpeechAvailable() && text.trim() !== "", status, disabled, press };
}
