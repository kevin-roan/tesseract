import { useEffect } from "react";
import { clearSpeechError, useSpeechStore } from "../player";
import { enterSpeechView } from "../viewers";

/** Shows failures for the replies in `ids` and stops reading them when the view goes away. Pass a stable `ids`. */
export function useSpeechView(ids: readonly string[], notify: (error: string) => void): boolean {
  const reading = useSpeechStore((state) => state.activeId !== null && ids.includes(state.activeId));
  const error = useSpeechStore((state) => state.error);
  useEffect(() => enterSpeechView(ids), [ids]);
  useEffect(() => {
    if (!reading || error === null) return;
    notify(error);
    clearSpeechError();
  }, [reading, error, notify]);
  return reading;
}
