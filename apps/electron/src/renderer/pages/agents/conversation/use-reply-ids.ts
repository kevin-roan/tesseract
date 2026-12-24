import type { AgentRun } from "@tesseract/protocol";
import { useMemo } from "react";
import { replyIds } from "../timeline/run-info";

/** Keeps the same array until the shown turns change, although `run` is replaced on every update. */
export function useReplyIds(run: AgentRun | null, runs: readonly AgentRun[] | undefined): readonly string[] {
  const key = replyIds(run, runs).join("\n");
  return useMemo(() => (key ? key.split("\n") : []), [key]);
}
