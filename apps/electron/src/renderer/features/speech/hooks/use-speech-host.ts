import { useEffect } from "react";
import { notifySpeechError } from "../notify";
import { clearSpeechError, useSpeechStore } from "../player";
import { hostBackgroundSpeech } from "../viewers";

/** Keeps replies being read after leaving their chat; the window shows a `BackgroundSpeech` for them. */
export function useSpeechHost(): void {
  const error = useSpeechStore((state) => (state.background ? state.error : null));
  useEffect(hostBackgroundSpeech, []);
  useEffect(() => {
    if (error === null) return;
    notifySpeechError(error);
    clearSpeechError();
  }, [error]);
}
