import { useCallback, useState } from "react";

import { isSpeechAvailable } from "../services/speech-player";
import { useSpeechSettingsStore } from "../store/speech-settings-store";
import { SPEECH_COPY } from "../utils/content";
import { LEVEL_FORMATS } from "../utils/controls";

/** The settings row and the sheet it opens; `null` where nothing can be read aloud. */
export function useReadAloudEntry() {
  const rate = useSpeechSettingsStore((state) => state.rate);
  const [visible, setVisible] = useState(false);
  const open = useCallback(() => setVisible(true), []);
  const onClose = useCallback(() => setVisible(false), []);
  if (!isSpeechAvailable()) return null;
  return { title: SPEECH_COPY.title, value: LEVEL_FORMATS.rate(rate), open, sheet: { visible, onClose } };
}
