import { useQuery } from "@tanstack/react-query";
import { DEVICE_VOICE_ID, PIPER_VOICE_PREFIX, resolveReadAloudVoice } from "@tesseract/protocol";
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
import { englishVoices, sortVoices, voiceOptions } from "../../../features/speech/voices";
import { usePreferencesToast } from "../shared/use-preferences-toast";
import { SAMPLE_IDS } from "./constants";
import { READ_ALOUD_LABELS as L } from "./labels";
import { usePiperVoices } from "./use-piper-voices";

export function useReadAloud() {
  const { rate, voiceId } = useSpeechOptions();
  const { mutate } = useUpdateSettings();
  const toast = usePreferencesToast();
  const piper = usePiperVoices();
  const device = useQuery({ queryKey: SPEECH_QUERY_KEY, queryFn: () => speechApi.engine.voices(), retry: false });
  const notify = useCallback((error: string) => toast(SPEECH_LABELS.failed(error), true), [toast]);
  const playing = useSpeechView(SAMPLE_IDS, notify);
  const downloaded = piper.status?.voices.filter((voice) => voice.installed) ?? [];
  const options = useMemo(
    () => [
      { id: "", label: L.automatic },
      ...downloaded.map(({ id, name, accent }) => ({ id: `${PIPER_VOICE_PREFIX}${id}`, label: L.piperOption(name, accent) })),
      { id: DEVICE_VOICE_ID, label: L.deviceDefault },
      ...voiceOptions(sortVoices(englishVoices(device.data ?? [], voiceId), navigator.language)),
    ],
    [piper.status, device.data, voiceId],
  );
  const save = (patch: Partial<AppSettings>) => mutate(patch, { onError: (error) => toast(L.saveFailed(describeError(error)), true) });
  const reading = resolveReadAloudVoice(voiceId, piper.status);
  const readingName = downloaded.find((voice) => voice.id === reading.piper)?.name;

  return {
    rates: rateOptions(rate),
    rate: String(rate),
    setRate: (value: string) => save({ readAloudRate: Number(value) }),
    voices: options,
    voiceId: options.some(({ id }) => id === voiceId) ? voiceId : "",
    setVoice: (id: string) => save({ readAloudVoice: id }),
    /** What is read with, or why the device's voices can't be. */
    voiceNote: readingName ? L.usingPiper(readingName) : device.error ? describeError(device.error) : L.usingDevice,
    piper: {
      message: piper.message,
      voices: (piper.status?.voices ?? []).map((voice) => {
        const selected = reading.piper === voice.id;
        const choice = `${PIPER_VOICE_PREFIX}${voice.id}`;
        const forget = () => {
          if (voiceId === choice) save({ readAloudVoice: "" });
        };
        return {
          id: voice.id,
          name: voice.name,
          detail: voice.error ?? L.piperDetail(voice.accent, voice.quality, voice.sizeBytes),
          label: voice.installing
            ? L.downloading(voice.progress)
            : !voice.installed
              ? voice.error
                ? L.retry
                : L.download
              : selected
                ? L.inUse
                : L.use,
          disabled: voice.installing || (voice.installed && selected),
          activate: () => (voice.installed ? save({ readAloudVoice: choice }) : piper.download(voice.id)),
          remove: voice.installed ? { label: L.delete(voice.name), disabled: piper.removing, activate: () => piper.remove(voice.id, forget) } : null,
        };
      }),
    },
    playing,
    togglePreview: () => (playing ? stopSpeech() : playSpeech(SPEECH_SAMPLE_ID, L.sample)),
  };
}
