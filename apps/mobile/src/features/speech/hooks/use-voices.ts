import { useEffect, useMemo, useState } from "react";

import { listVoices } from "../services/speech-player";
import type { SpeechVoice } from "../types";
import { deviceLocale, deviceVoices, sortVoices } from "../utils/voices";

/** The device's voices, read again whenever `enabled` turns on: they can be installed in the system settings meanwhile. */
export function useVoices(enabled: boolean, selectedId: string | null) {
  const [voices, setVoices] = useState<SpeechVoice[] | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let current = true;
    listVoices()
      .catch((): SpeechVoice[] => [])
      .then((found) => {
        if (current) setVoices(sortVoices(found, deviceLocale()));
      });
    return () => {
      current = false;
    };
  }, [enabled]);

  const own = useMemo(() => deviceVoices(voices ?? [], deviceLocale(), selectedId), [voices, selectedId]);
  return {
    loading: voices === null,
    voices: showAll && voices ? voices : own,
    selected: voices?.find((voice) => voice.id === selectedId) ?? null,
    showAll,
    /** Left out when every voice is already in the list. */
    toggleAll: voices && own.length < voices.length ? () => setShowAll((shown) => !shown) : undefined,
  };
}
