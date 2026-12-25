import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { useUpdateSettings } from "../../../app/settings";
import { useVoiceStore } from "../../voice";
import { SPEAK_FACES, SPEECH_LABELS } from "../labels";
import { rateOptions } from "../rates";
import { pauseSpeech, resumeSpeech, skipSpeech, stopSpeech, useSpeechStore } from "../player";
import { useSpeechOptions } from "./use-speech-options";

const back = () => skipSpeech(-1);
const forward = () => skipSpeech(1);

/** The window's reading and what can be done with it, wherever its player is shown. */
export function useSpeechPlayer() {
  const { rate } = useSpeechOptions();
  const { mutate } = useUpdateSettings();
  const { status, sentence, index, total } = useSpeechStore(
    useShallow((state) => ({ status: state.status, sentence: state.sentences[state.index] ?? "", index: state.index, total: state.sentences.length })),
  );
  const recording = useVoiceStore((state) => state.phase === "starting" || state.phase === "recording");

  useEffect(() => {
    if (recording) pauseSpeech();
  }, [recording]);

  const preparing = status === "preparing";

  return {
    active: status !== "idle",
    face: SPEAK_FACES[status],
    preparing,
    sentence: preparing ? SPEECH_LABELS.preparing : sentence,
    position: preparing ? null : SPEECH_LABELS.position(index, total),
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

export type SpeechPlayerState = ReturnType<typeof useSpeechPlayer>;
