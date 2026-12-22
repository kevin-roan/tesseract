import { useCallback } from "react";
import { isApiError } from "@tesseract/client";
import { LIMITS } from "@tesseract/protocol";

import { useAnswerAgentQuestion } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { describeError } from "@/features/sandbox/utils/errors";
import { completeAction, type IslandAction, type IslandActionResult } from "@/modules/tesseract-island";

import { reachComputer } from "../services/reach-computer";
import { useFloatingChatStore } from "../store/floating-chat-store";
import { useQuickAsk } from "./use-quick-ask";

export const ANSWER_COPY = {
  sent: "Answered.",
  stale: "This question is no longer waiting for an answer.",
  inChat: "Open the chat to answer this one.",
  incomplete: "There is nothing to answer.",
  tooLong: "The answer is too long.",
} as const;

/** What the island, notifications and links can ask of the floating chat. */
export function useIslandChat() {
  const { client } = useSandboxClient();
  const { mutateAsync: sendAnswer } = useAnswerAgentQuestion();
  const ask = useQuickAsk();

  const openChat = useCallback(
    ({ runId, attach }: Pick<IslandAction, "runId" | "attach">) =>
      useFloatingChatStore.getState().show({ ...(runId ? { runId } : {}), attach: attach ?? null }),
    [],
  );

  const answer = useCallback(
    async ({ id, runId, questionId, answer: text }: IslandAction): Promise<IslandActionResult> => {
      const value = text?.trim();
      const attempt = async (): Promise<IslandActionResult> => {
        if (!runId || !questionId || !value) return { ok: false, message: ANSWER_COPY.incomplete };
        if (value.length > LIMITS.maxQuestionAnswerLength) return { ok: false, message: ANSWER_COPY.tooLong };
        await reachComputer();
        if (!client) throw new Error("No computer is added.");
        // The cached run can be as old as the last time the app was open, so ask which question is waiting now.
        const pending = (await client.getAgentRun(runId)).pendingQuestion;
        if (pending?.id !== questionId) return { ok: false, message: ANSWER_COPY.stale };
        if (pending.questions.length !== 1) return { ok: false, message: ANSWER_COPY.inChat };
        await sendAnswer({ runId, questionId, answers: [[value]] });
        return { ok: true, message: ANSWER_COPY.sent };
      };
      const result = await attempt().catch((error: unknown) => ({
        ok: false,
        message: isApiError(error, "conflict") ? ANSWER_COPY.stale : describeError(error),
      }));
      if (id) await completeAction(id, result).catch(() => undefined);
      return result;
    },
    [client, sendAnswer],
  );

  return { openChat, ask, answer };
}
