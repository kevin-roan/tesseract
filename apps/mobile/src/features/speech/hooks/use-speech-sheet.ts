import { DEVICE_VOICE_ID, PIPER_VOICE_PREFIX } from "@tesseract/protocol";
import { useCallback, useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";

import { speechPlayer } from "../services/speech-player";
import { setSpeechSource } from "../services/speech-source";
import { useSpeechSettingsStore } from "../store/speech-settings-store";
import { useSpeechStore } from "../store/speech-store";
import { SPEECH_RANGES } from "../utils/constants";
import { SPEECH_COPY, SPEECH_LEVEL_LABELS } from "../utils/content";
import { isDefaultSettings, LEVEL_FORMATS, SAMPLE_SPEECH_ID, SPEECH_LEVELS } from "../utils/controls";
import { usePiperVoices } from "./use-piper-voices";
import { useVoices } from "./use-voices";

type SheetPage = "controls" | "voices";

const isSampling = () => useSpeechStore.getState().activeId === SAMPLE_SPEECH_ID;

export function useSpeechSheet(visible: boolean) {
  const [page, setPage] = useState<SheetPage>("controls");
  const settings = useSpeechSettingsStore(useShallow(({ rate, pitch, volume, voiceId }) => ({ rate, pitch, volume, voiceId })));
  const update = useSpeechSettingsStore((state) => state.update);
  const reset = useSpeechSettingsStore((state) => state.reset);
  const voices = useVoices(visible, settings.voiceId);
  const { client } = useSandboxClient();
  const piper = usePiperVoices(visible, client);
  const piperName = piper.voices.find(({ id, installed }) => installed && `${PIPER_VOICE_PREFIX}${id}` === settings.voiceId)?.name;
  const sampling = useSpeechStore((state) => state.activeId === SAMPLE_SPEECH_ID && state.status !== "idle");
  const reading = useSpeechStore((state) => state.activeId !== SAMPLE_SPEECH_ID && state.status !== "idle");
  const sampleError = useSpeechStore((state) => (state.activeId === SAMPLE_SPEECH_ID ? state.error : null));

  useEffect(() => {
    if (!visible) return;
    return () => {
      if (isSampling()) speechPlayer.stop();
    };
  }, [visible]);

  return {
    page,
    openVoices: useCallback(() => setPage("voices"), []),
    showControls: useCallback(() => setPage("controls"), []),
    levels: SPEECH_LEVELS.map((level) => ({
      level,
      ...SPEECH_RANGES[level],
      label: SPEECH_LEVEL_LABELS[level],
      value: settings[level],
      format: LEVEL_FORMATS[level],
      onChange: (value: number) => update({ [level]: value }),
    })),
    voices,
    voiceId: settings.voiceId,
    piper: {
      ...piper,
      remove: (id: string) => {
        piper.remove(id);
        if (settings.voiceId === `${PIPER_VOICE_PREFIX}${id}`) update({ voiceId: null });
      },
    },
    voiceLabel: piperName ?? voices.selected?.name ?? (settings.voiceId === DEVICE_VOICE_ID ? SPEECH_COPY.defaultVoice : SPEECH_COPY.automatic),
    selectVoice: useCallback((voiceId: string | null) => update({ voiceId }), [update]),
    reading,
    sampling,
    sampleError,
    dismissError: speechPlayer.stop,
    preview: () => {
      if (sampling) return speechPlayer.stop();
      setSpeechSource(client);
      void speechPlayer.play(SAMPLE_SPEECH_ID, SPEECH_COPY.sample);
    },
    reset,
    canReset: !isDefaultSettings(settings),
  };
}

export type SpeechSheetState = ReturnType<typeof useSpeechSheet>;
