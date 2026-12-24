import { useEffect, useMemo } from "react";
import { useLoadedSettings } from "../../../app/settings";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { configureSpeech } from "../player";
import type { SpeechOptions } from "../types";

/** The saved speed and voice, kept in step with the player. */
export function useSpeechOptions(): SpeechOptions {
  const settings = useLoadedSettings();
  const { readAloudRate: rate, readAloudVoice: voiceId } = settings ?? DEFAULT_SETTINGS;
  const options = useMemo(() => ({ rate, voiceId }), [rate, voiceId]);
  const loaded = settings !== null;
  useEffect(() => {
    if (loaded) configureSpeech(options);
  }, [loaded, options]);
  return options;
}
