import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_AGENT_KIND, type AgentRunChoice } from "@tesseract/protocol";

import { RUN_CHOICE_SHEET } from "../utils/agents";
import { useComposerAgent } from "./use-composer-agent";

export type RunChoiceSheet = "agent" | "model" | "effort";

/**
 * Provider, model and effort of a prompt that starts later, e.g. an issue or a verdict's step.
 * `saved` is what it holds; without one it follows the computer's default until the user picks.
 */
export function useRunChoice(saved: AgentRunChoice | null | undefined, onChange?: (choice: AgentRunChoice) => void) {
  const { agent, model, effort, request, problem, waiting, manage } = useComposerAgent({
    defaultAgent: saved?.agent ?? (saved?.model && !saved.providerId ? DEFAULT_AGENT_KIND : null),
    defaultProviderId: saved?.providerId ?? null,
    defaultModel: saved?.model ?? null,
    defaultEffort: saved?.effort ?? null,
  });
  const [sheet, setSheet] = useState<RunChoiceSheet | null>(null);
  const [picks, setPicks] = useState(0);
  const picked = useCallback(
    (select: (id: string) => void) => (id: string) => {
      select(id);
      setPicks((count) => count + 1);
    },
    [],
  );

  const report = useRef({ onChange, request });
  report.current = { onChange, request };
  useEffect(() => {
    if (picks > 0) report.current.onChange?.(report.current.request);
  }, [picks]);

  return {
    agent: { ...agent, sheet: RUN_CHOICE_SHEET, select: picked(agent.select) },
    model: { ...model, select: picked(model.select) },
    effort: effort ? { ...effort, select: picked(effort.select) } : null,
    /** What is shown, whether the user picked it or not. */
    request,
    /** What the user picked or saved; null leaves it to the default provider. */
    chosen: picks > 0 ? request : (saved ?? null),
    problem,
    waiting,
    manage,
    sheet,
    openSheet: setSheet,
    closeSheet: () => setSheet(null),
  };
}

export type RunChoiceState = ReturnType<typeof useRunChoice>;
