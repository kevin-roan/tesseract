import { useCallback } from "react";

import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";

import { isSpeechAvailable, speechPlayer } from "../services/speech-player";
import { setSpeechSource } from "../services/speech-source";
import { useMicrophoneStore } from "../store/microphone-store";
import { useSpeechStore } from "../store/speech-store";
import { SPEECH_SCRIPT_TIMEOUT_MS } from "../utils/engine-constants";

export function useReplySpeech(id: string, text: string) {
  const status = useSpeechStore((state) => (state.activeId === id ? state.status : "idle"));
  const disabled = useMicrophoneStore((state) => state.busy);
  const { client } = useSandboxClient();
  const press = useCallback(() => {
    if (status === "loading") return speechPlayer.stop();
    setSpeechSource(client);
    const write = client
      ? async (signal: AbortSignal) => (await client.speechScript({ text, runId: id }, { signal, timeoutMs: SPEECH_SCRIPT_TIMEOUT_MS })).text
      : undefined;
    void speechPlayer.toggle(id, text, write);
  }, [client, id, status, text]);
  return { available: isSpeechAvailable() && text.trim() !== "", status, disabled, press };
}
