import { connectedClient } from "./client";
import { SPEECH_SCRIPT_TIMEOUT_MS } from "./constants";
import type { SpeechSource, SpokenReply } from "./types";

/** A reply its own provider puts into spoken words. */
export function spokenReply(text: string, source: SpeechSource): SpokenReply {
  return {
    source,
    write: async (signal) => {
      const client = connectedClient();
      return client ? (await client.speechScript({ text, ...source }, { signal, timeoutMs: SPEECH_SCRIPT_TIMEOUT_MS })).text : null;
    },
  };
}
