import { useEffect } from "react";
import { VOICE } from "../constants";
import { isVoiceHotkey, releasesVoiceHotkey } from "../hotkey";
import { cancelVoice, finishVoice, startVoice, useVoiceStore } from "../session";

/**
 * Alt+Space: hold to talk and release to transcribe; a quick press keeps recording
 * until Alt+Space is pressed again. Escape cancels.
 */
export function useVoiceHotkey(): void {
  useEffect(() => {
    let holdStartedAt: number | null = null;
    const onKeyDown = (event: KeyboardEvent) => {
      const { phase } = useVoiceStore.getState();
      if (event.key === "Escape" && (phase === "recording" || phase === "starting")) {
        event.preventDefault();
        holdStartedAt = null;
        cancelVoice();
        return;
      }
      if (!isVoiceHotkey(event)) return;
      event.preventDefault();
      if (event.repeat) return;
      if (phase === "recording" || phase === "starting") {
        holdStartedAt = null;
        void finishVoice();
        return;
      }
      if (phase === "transcribing") return;
      holdStartedAt = performance.now();
      void startVoice();
    };
    const release = () => {
      if (holdStartedAt === null) return;
      const held = performance.now() - holdStartedAt;
      holdStartedAt = null;
      if (held >= VOICE.holdMs) void finishVoice();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (releasesVoiceHotkey(event)) release();
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", release);
    };
  }, []);
}
