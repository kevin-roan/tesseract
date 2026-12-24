import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import type { AppSettings } from "../../../../shared/contracts/app";
import { describeError } from "../../../app/connection";
import { useUpdateSettings } from "../../../app/settings";
import { SPEECH_QUERY_KEY, SPEECH_SAMPLE_ID } from "../../../features/speech/constants";
import { speechApi } from "../../../features/speech/engine";
import { useSpeechOptions } from "../../../features/speech/hooks/use-speech-options";
import { useSpeechView } from "../../../features/speech/hooks/use-speech-view";
import { SPEECH_LABELS } from "../../../features/speech/labels";
import { playSpeech, stopSpeech } from "../../../features/speech/player";
import { rateOptions } from "../../../features/speech/rates";
import { sortVoices, voiceOptions } from "../../../features/speech/voices";
import { usePreferencesToast } from "../shared/use-preferences-toast";
import { SAMPLE_IDS } from "./constants";
import { READ_ALOUD_LABELS as L } from "./labels";

export function useReadAloud() {
  const { rate, voiceId } = useSpeechOptions();
  const { mutate } = useUpdateSettings();
  const toast = usePreferencesToast();
  const voices = useQuery({ queryKey: SPEECH_QUERY_KEY, queryFn: () => speechApi.engine.voices(), retry: false });
  const notify = useCallback((error: string) => toast(SPEECH_LABELS.failed(error), true), [toast]);
  const playing = useSpeechView(SAMPLE_IDS, notify);
  const options = useMemo(() => voiceOptions(sortVoices(voices.data ?? [], navigator.language), L.defaultVoice), [voices.data]);
  const save = (patch: Partial<AppSettings>) => mutate(patch, { onError: (error) => toast(L.saveFailed(describeError(error)), true) });

  return {
    rates: rateOptions(rate),
    rate: String(rate),
    setRate: (value: string) => save({ readAloudRate: Number(value) }),
    voices: options,
    voiceId: options.some(({ id }) => id === voiceId) ? voiceId : "",
    setVoice: (id: string) => save({ readAloudVoice: id }),
    problem: voices.error ? describeError(voices.error) : undefined,
    playing,
    togglePreview: () => (playing ? stopSpeech() : playSpeech(SPEECH_SAMPLE_ID, L.sample)),
  };
}
