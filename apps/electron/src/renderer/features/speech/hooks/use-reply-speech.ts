import { useVoiceStore } from "../../voice";
import { SPEAK_FACES } from "../labels";
import { toggleSpeech, useSpeechStore } from "../player";
import { spokenReply } from "../script";

export function useReplySpeech(id: string, text: string, sessionId?: string) {
  const status = useSpeechStore((state) => (state.activeId === id ? state.status : "idle"));
  const recording = useVoiceStore((state) => state.phase === "starting" || state.phase === "recording");
  const toggle = () => toggleSpeech(id, text, spokenReply(text, sessionId ? { sessionId } : { runId: id }));
  return { ...SPEAK_FACES[status], active: status !== "idle", disabled: recording, toggle };
}
