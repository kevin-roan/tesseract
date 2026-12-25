import { useCallback, useEffect } from "react";
import type { Provider } from "@tesseract/protocol";

import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";

import { useDismissedProblemsStore } from "../store/dismissed-problems-store";
import type { ProviderProblem } from "../utils/providers";

/** Lets the user put away a warning that does not stop messages. It returns when the provider breaks again after working. */
export function useDismissibleProblem(problem: ProviderProblem | null, provider: Pick<Provider, "id" | "state"> | undefined) {
  const sandboxId = useActiveSandbox()?.id;
  const key = sandboxId && provider ? `${sandboxId}:${provider.id}` : null;
  const dismissed = useDismissedProblemsStore((state) => (key ? state.dismissed[key] : undefined));
  const store = useDismissedProblemsStore((state) => state.dismiss);
  const restore = useDismissedProblemsStore((state) => state.restore);

  const ready = provider?.state === "ready";
  useEffect(() => {
    if (key && ready && dismissed !== undefined) restore(key);
  }, [key, ready, dismissed, restore]);

  const message = problem && !problem.blocks ? problem.message : null;
  const dismiss = useCallback(() => {
    if (key && message !== null) store(key, message);
  }, [key, message, store]);

  return {
    problem: message !== null && message === dismissed ? null : problem,
    /** Null when there is nothing the user may put away. */
    dismissProblem: key && message !== null ? dismiss : null,
  };
}
