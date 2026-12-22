import type { AgentRun } from "@tesseract/protocol";
import { useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { showToast } from "../../../components/Toast";
import { formatLabel, QUESTION_LABELS } from "../../../features/agents/labels";
import { isRunning } from "../timeline/run-info";

export function useRunQuestion(run: AgentRun | null, onRun: (run: AgentRun) => void) {
  const client = useApiClient();
  const [busy, setBusy] = useState(false);
  const pending = run && isRunning(run) ? (run.pendingQuestion ?? null) : null;

  const answer = (answers: string[][] | null) => {
    if (!client || !run || !pending || busy) return;
    setBusy(true);
    client
      .answerAgentQuestion(run.id, { questionId: pending.id, answers })
      .then(onRun, (error: unknown) => showToast(formatLabel(QUESTION_LABELS.failed, { error: describeError(error) }), { tone: "danger" }))
      .finally(() => setBusy(false));
  };

  return { pending, busy, answer };
}
