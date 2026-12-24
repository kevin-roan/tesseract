import { useCallback, useMemo, useState } from "react";
import { canForkRun, type AgentRun } from "@tesseract/protocol";

import { earlierTurns } from "@/features/chat/utils/messages";

export type RunForkState = ReturnType<typeof useRunFork>;

/**
 * A fork being drafted from one reply of the open chat: the chat shows up to that reply, and only sending starts the
 * new one. The original is never touched, so its newest turn may still be running.
 */
export function useRunFork(run: AgentRun | undefined, history: readonly AgentRun[], runs: readonly AgentRun[] | undefined) {
  const [sourceId, setSourceId] = useState<string | null>(null);
  const turns = useMemo(() => (run ? [...history, run] : []), [history, run]);
  const source = useMemo(() => turns.find((turn) => turn.id === sourceId) ?? null, [turns, sourceId]);
  const shown = useMemo(() => (source ? [...earlierTurns(runs, source), source] : null), [runs, source]);
  const canFork = useCallback((turn: AgentRun) => canForkRun(turn, runs ?? turns), [runs, turns]);
  const newestId = useMemo(() => turns.findLast(canFork)?.id ?? null, [turns, canFork]);
  const cancel = useCallback(() => setSourceId(null), []);

  return { source, turns: shown, canFork, newestId, start: setSourceId, cancel };
}
