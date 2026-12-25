import type { AgentRun } from "@tesseract/protocol";
import type { SpeechSource } from "../features/speech";

/** The newest run of the chat a spoken reply is from; the run itself when its chat isn't listed. */
export function newestTurn(runs: readonly AgentRun[], { runId, sessionId }: SpeechSource): string | undefined {
  const chat = sessionId ?? runs.find(({ id }) => id === runId)?.sessionId;
  const turns = chat ? runs.filter((run) => run.sessionId === chat || run.resumedSessionId === chat) : [];
  return turns.reduce<AgentRun | null>((newest, run) => (newest && newest.startedAt >= run.startedAt ? newest : run), null)?.id ?? runId;
}
