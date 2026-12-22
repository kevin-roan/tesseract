import { useEffect, useRef } from "react";
import { keyContextValues } from "../../../app/shortcuts/context";
import { useResolvedBindings } from "../../../app/shortcuts/use-keymap";
import { VOICE } from "../constants";
import { isEmptyComposerField, isPlainSpace, pressedVoiceHotkey, releasesVoiceHotkey, type HeldHotkey } from "../hotkey";
import { cancelVoice, finishVoice, startVoice, useVoiceStore } from "../session";

/**
 * The voiceDictate keys (Alt+Space): hold to talk and release to transcribe; a quick press keeps recording
 * until they are pressed again. Escape cancels.
 * Holding Space in an empty composer also opens voice mode, like the Claude CLI: release to transcribe.
 */
export function useVoiceHotkey(): void {
  const bindings = useResolvedBindings();
  const latest = useRef(bindings);
  useEffect(() => {
    latest.current = bindings;
  }, [bindings]);
  useEffect(() => {
    let holdStartedAt: number | null = null;
    let held: HeldHotkey | null = null;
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
      const pressed = pressedVoiceHotkey(event, latest.current, keyContextValues());
      if (!pressed) return;
      event.preventDefault();
      if (event.repeat) return;
      if (phase === "recording" || phase === "starting") {
        holdStartedAt = null;
        void finishVoice();
        return;
      }
      if (phase === "transcribing") return;
      held = pressed;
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
      const heldMs = performance.now() - holdStartedAt;
      holdStartedAt = null;
      if (heldMs >= VOICE.holdMs) void finishVoice();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") releaseSpace();
      if (held && releasesVoiceHotkey(event, held)) release();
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
