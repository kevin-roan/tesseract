import { useEffect } from "react";
import { VOICE } from "../constants";
import { isEmptyComposerField, isPlainSpace, isVoiceHotkey, releasesVoiceHotkey } from "../hotkey";
import { cancelVoice, finishVoice, startVoice, useVoiceStore } from "../session";

/**
 * Alt+Space: hold to talk and release to transcribe; a quick press keeps recording
 * until Alt+Space is pressed again. Escape cancels.
 * Holding Space in an empty composer also opens voice mode, like the Claude CLI: release to transcribe.
 */
export function useVoiceHotkey(): void {
  useEffect(() => {
    let holdStartedAt: number | null = null;
    let spaceTimer: ReturnType<typeof setTimeout> | null = null;
    let spaceRecording = false;
    const clearSpaceTimer = () => {
      if (spaceTimer === null) return;
      clearTimeout(spaceTimer);
      spaceTimer = null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const { phase } = useVoiceStore.getState();
      if (event.key === "Escape" && (phase === "recording" || phase === "starting")) {
        event.preventDefault();
        holdStartedAt = null;
        clearSpaceTimer();
        spaceRecording = false;
        cancelVoice();
        return;
      }
      if (isPlainSpace(event) && (spaceTimer !== null || spaceRecording)) {
        event.preventDefault();
        return;
      }
      if (isPlainSpace(event) && phase === "idle" && isEmptyComposerField(event.target)) {
        event.preventDefault();
        if (event.repeat) return;
        spaceTimer = setTimeout(() => {
          spaceTimer = null;
          spaceRecording = true;
          void startVoice();
        }, VOICE.spaceHoldMs);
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
    const releaseSpace = () => {
      clearSpaceTimer();
      if (!spaceRecording) return;
      spaceRecording = false;
      void finishVoice();
    };
    const release = () => {
      releaseSpace();
      if (holdStartedAt === null) return;
      const held = performance.now() - holdStartedAt;
      holdStartedAt = null;
      if (held >= VOICE.holdMs) void finishVoice();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") releaseSpace();
      if (releasesVoiceHotkey(event)) release();
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", release);
    return () => {
      clearSpaceTimer();
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", release);
    };
  }, []);
}
