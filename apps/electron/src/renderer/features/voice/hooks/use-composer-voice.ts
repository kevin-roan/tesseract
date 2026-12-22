import { useCallback, useEffect, useId, useRef } from "react";
import { useShallow } from "zustand/react/shallow";
import { useShortcutKeys } from "../../../app/shortcuts/use-keymap";
import { VOICE } from "../constants";
import { VOICE_LABELS } from "../labels";
import { appendTranscript, formatDuration, padLevels } from "../levels";
import { activeVoiceTarget, cancelVoice, finishVoice, focusVoiceTarget, registerVoiceTarget, retryVoice, startVoice, useVoiceStore } from "../session";

export interface ComposerVoiceBar {
  phase: "recording" | "transcribing" | "failed";
  levels: number[];
  elapsedLabel: string;
  error: string | null;
  onCancel(): void;
  onFinish(): void;
  onRetry(): void;
}

export interface ComposerVoice {
  bar: ComposerVoiceBar | null;
  onMic(): void;
  onFocus(): void;
  micLabel: string;
  micShortcut: string;
  micDisabled: boolean;
}

/** Makes a composer take dictated text: its mic button, its recording bar, and the voice hotkey target. */
export interface ComposerVoiceOptions {
  disabled?: boolean;
  /** False while the composer is off screen, so the hotkey dictates somewhere visible. */
  visible?: boolean;
}

export function useComposerVoice(value: string, onChange: (value: string) => void, { disabled = false, visible = true }: ComposerVoiceOptions = {}): ComposerVoice {
  const id = useId();
  const shortcut = useShortcutKeys();
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };

  useEffect(() => {
    if (!visible) return;
    return registerVoiceTarget(id, (text) => latest.current.onChange(appendTranscript(latest.current.value, text)));
  }, [id, visible]);

  const { active, phase, levels, elapsedMs, error } = useVoiceStore(
    useShallow((state) => ({ active: activeVoiceTarget(state) === id, phase: state.phase, levels: state.levels, elapsedMs: state.elapsedMs, error: state.error })),
  );

  const onFocus = useCallback(() => focusVoiceTarget(id), [id]);
  const onMic = useCallback(() => {
    focusVoiceTarget(id);
    void startVoice();
  }, [id]);

  const shown = phase === "starting" ? "recording" : phase;
  return {
    bar:
      active && shown !== "idle"
        ? {
            phase: shown,
            levels: padLevels(levels, VOICE.levelCount),
            elapsedLabel: formatDuration(elapsedMs),
            error,
            onCancel: cancelVoice,
            onFinish: () => void finishVoice(),
            onRetry: retryVoice,
          }
        : null,
    onMic,
    onFocus,
    micLabel: VOICE_LABELS.mic,
    micShortcut: VOICE_LABELS.micShortcut(shortcut("voiceDictate")),
    micDisabled: disabled,
  };
}
