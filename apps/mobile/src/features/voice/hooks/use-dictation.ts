import { useCallback, useEffect, useRef, useState } from "react";

import { describeError } from "@/features/sandbox/utils/errors";
import { playHaptic } from "@/lib/haptics";

import { requestDictationPermission, startDictation, type DictationResult, type DictationSession } from "../services/dictation";
import type { VoicePhase } from "../types";
import { DICTATION_COPY, DICTATION_TICK_MS, EMPTY_TRANSCRIPT, LIVE_LEVEL_COUNT, MAX_RECORDING_MS } from "../utils/constants";
import { formatDuration, padLevels, pushLevel } from "../utils/levels";

type DictationOptions = {
  onFinished: (text: string) => void;
};

/** Speech recognised on the device while the user talks, with the words so far in `transcript`. */
export function useDictation({ onFinished }: DictationOptions) {
  const [phase, setPhase] = useState<Exclude<VoicePhase, "failed">>("idle");
  const [transcript, setTranscript] = useState(EMPTY_TRANSCRIPT);
  const [levels, setLevels] = useState<number[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<DictationSession | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const onFinishedRef = useRef(onFinished);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionRef.current?.cancel();
      sessionRef.current = null;
    };
  }, []);

  const onEnd = useCallback((result: DictationResult) => {
    sessionRef.current = null;
    setPhase("idle");
    setError(result.error);
    if (result.text) onFinishedRef.current(result.text);
  }, []);

  const start = useCallback(async () => {
    if (startingRef.current || sessionRef.current) return false;
    startingRef.current = true;
    setError(null);
    try {
      if (!(await requestDictationPermission())) {
        setError(DICTATION_COPY.denied);
        return false;
      }
      setTranscript(EMPTY_TRANSCRIPT);
      setLevels([]);
      setElapsedMs(0);
      const session = await startDictation({
        onTranscript: setTranscript,
        onLevel: (level) => setLevels((current) => pushLevel(current, level, LIVE_LEVEL_COUNT)),
        onEnd,
      });
      if (!mountedRef.current) {
        session.cancel();
        return false;
      }
      sessionRef.current = session;
      setPhase("recording");
      return true;
    } catch (cause) {
      setError(describeError(cause));
      return false;
    } finally {
      startingRef.current = false;
    }
  }, [onEnd]);

  const stop = useCallback(async () => {
    if (!sessionRef.current) return;
    playHaptic("recordStop");
    setPhase("transcribing");
    sessionRef.current.stop();
  }, []);

  const cancel = useCallback(async () => {
    sessionRef.current?.cancel();
    sessionRef.current = null;
    setPhase("idle");
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setElapsedMs(elapsed);
      if (elapsed >= MAX_RECORDING_MS) void stop();
    }, DICTATION_TICK_MS);
    return () => clearInterval(timer);
  }, [phase, stop]);

  const clearError = useCallback(() => setError(null), []);

  return {
    phase,
    active: phase !== "idle",
    transcript,
    levels: padLevels(levels, LIVE_LEVEL_COUNT),
    elapsedLabel: formatDuration(elapsedMs),
    error,
    start,
    stop,
    cancel,
    clearError,
  };
}
