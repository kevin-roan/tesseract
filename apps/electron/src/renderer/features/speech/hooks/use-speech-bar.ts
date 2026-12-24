import { useCallback, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { useUpdateSettings } from "../../../app/settings";
import { showToast } from "../../../components/Toast";
import { useVoiceStore } from "../../voice";
import { SPEAK_FACES, SPEECH_LABELS } from "../labels";
import { rateOptions } from "../rates";
import { pauseSpeech, resumeSpeech, skipSpeech, stopSpeech, useSpeechStore } from "../player";
import { useSpeechOptions } from "./use-speech-options";
import { useSpeechView } from "./use-speech-view";

const back = () => skipSpeech(-1);
const forward = () => skipSpeech(1);

export function useSpeechBar(ids: readonly string[]) {
  const notify = useCallback((error: string) => void showToast(SPEECH_LABELS.failed(error)), []);
  const reading = useSpeechView(ids, notify);
  const { rate } = useSpeechOptions();
  const { mutate } = useUpdateSettings();
  const { status, sentence, index, total } = useSpeechStore(
    useShallow((state) => ({ status: state.status, sentence: state.sentences[state.index] ?? "", index: state.index, total: state.sentences.length })),
  );
  const recording = useVoiceStore((state) => state.phase === "starting" || state.phase === "recording");

  useEffect(() => {
    if (recording) pauseSpeech();
  }, [recording]);

  return {
    open: reading && status !== "idle",
    face: SPEAK_FACES[status],
    sentence,
    position: SPEECH_LABELS.position(index, total),
    recording,
    toggle: status === "paused" ? resumeSpeech : pauseSpeech,
    back,
    forward,
    stop: stopSpeech,
    rates: rateOptions(rate),
    rate: String(rate),
    setRate: (value: string) => mutate({ readAloudRate: Number(value) }),
  };
}
