import { withActionChoice, type AgentRunChoice, type Verdict } from "@tesseract/protocol";
import { useMemo } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { showToast } from "../../../components/Toast";
import { VERDICTS_LABELS } from "../labels";
import { useVerdictsCache } from "./use-verdicts-cache";

export interface VerdictActions {
  runNow(id: string): Promise<void>;
  retryChats(id: string): Promise<void>;
  cancel(id: string): Promise<void>;
  chooseAgent(verdict: Verdict, index: number, choice: AgentRunChoice): Promise<void>;
  remove(id: string): Promise<void>;
}

export function useVerdictActions(): VerdictActions {
  const client = useApiClient();
  const cache = useVerdictsCache();
  return useMemo(() => {
    const call = async (request: () => Promise<Verdict> | undefined, after: (verdict: Verdict) => void) => {
      try {
        const verdict = await request();
        if (verdict) after(verdict);
      } catch (error) {
        showToast(VERDICTS_LABELS.failed(describeError(error)));
      }
    };
    return {
      runNow: (id) => call(() => client?.runVerdict(id), cache.upsert),
      retryChats: (id) => call(() => client?.retryVerdict(id), cache.upsert),
      cancel: (id) => call(() => client?.cancelVerdict(id), cache.upsert),
      chooseAgent: (verdict, index, choice) => call(() => client?.updateVerdict(verdict.id, { actions: withActionChoice(verdict.actions, index, choice) }), cache.upsert),
      remove: (id) => call(() => client?.deleteVerdict(id), (verdict) => cache.remove(verdict.id)),
    };
  }, [client, cache]);
}
