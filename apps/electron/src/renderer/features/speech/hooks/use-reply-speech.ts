import { useVoiceStore } from "../../voice";
import { SPEAK_FACES } from "../labels";
import { toggleSpeech, useSpeechStore } from "../player";

export function useReplySpeech(id: string, text: string) {
  const status = useSpeechStore((state) => (state.activeId === id ? state.status : "idle"));
  const recording = useVoiceStore((state) => state.phase === "starting" || state.phase === "recording");
  return { ...SPEAK_FACES[status], active: status !== "idle", disabled: recording, toggle: () => toggleSpeech(id, text) };
}
