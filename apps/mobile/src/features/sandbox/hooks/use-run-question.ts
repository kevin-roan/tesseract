import { isFinalAgentRunState, type AgentRun } from "@tesseract/protocol";

import { describeError } from "../utils/errors";
import { useAnswerAgentQuestion } from "./use-sandbox-mutations";

export function useRunQuestion(run: AgentRun | undefined) {
  const { mutate, isPending, error, variables } = useAnswerAgentQuestion();
  const pending = run && !isFinalAgentRunState(run.state) ? (run.pendingQuestion ?? null) : null;
  if (!run || !pending) return null;
  return {
    pending,
    busy: isPending,
    error: error && variables?.questionId === pending.id ? describeError(error) : null,
    answer: (answers: string[][] | null) => mutate({ runId: run.id, questionId: pending.id, answers }),
  };
}
