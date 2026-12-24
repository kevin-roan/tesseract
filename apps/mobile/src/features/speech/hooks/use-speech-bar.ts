import { useCallback, useState } from "react";

import { speechPlayer } from "../services/speech-player";
import { useSpeechSettingsStore } from "../store/speech-settings-store";
import { useSpeechStore } from "../store/speech-store";
import { LEVEL_FORMATS, nextSpeed } from "../utils/controls";

/** Whether one of a chat's replies is being read, or failed to be. */
export function useSpeechBar(ids: readonly string[]) {
  const status = useSpeechStore((state) => (state.activeId !== null && ids.includes(state.activeId) ? state.status : "idle"));
  const error = useSpeechStore((state) => (state.activeId !== null && ids.includes(state.activeId) ? state.error : null));
  const [sheetOpen, setSheetOpen] = useState(false);
  return {
    status,
    error,
    dismissError: speechPlayer.stop,
    openSheet: useCallback(() => setSheetOpen(true), []),
    sheet: { visible: sheetOpen, onClose: useCallback(() => setSheetOpen(false), []) },
  };
}

export function useSpeechControls() {
  const status = useSpeechStore((state) => state.status);
  const progress = useSpeechStore((state) => state.progress);
  const sentence = useSpeechStore((state) => state.sentence);
  const rate = useSpeechSettingsStore((state) => state.rate);
  const update = useSpeechSettingsStore((state) => state.update);
  return {
    loading: status === "loading",
    paused: status === "paused",
    progress,
    sentence,
    speed: LEVEL_FORMATS.rate(rate),
    cycleSpeed: () => update({ rate: nextSpeed(rate) }),
    back: () => speechPlayer.skip(-1),
    forward: () => speechPlayer.skip(1),
    playPause: () => (status === "loading" ? speechPlayer.stop() : status === "paused" ? speechPlayer.resume() : speechPlayer.pause()),
    stop: () => speechPlayer.stop(),
  };
}
