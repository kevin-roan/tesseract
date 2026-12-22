import { useCallback, useEffect, useRef, useState } from "react";
import type { ClaudeAccountList } from "@tesseract/protocol";

import { showToast } from "@/components/ui/toast";
import { describeError } from "@/features/sandbox/utils/errors";
import { choose } from "@/lib/confirm";

import { useCarryStore } from "../store/carry-store";
import { CARRY_COPY, carryQuestion, needsCarry } from "../utils/carry";
import { useCopyClaudeSession } from "./use-claude-accounts";

type ChatCarryOptions = {
  sessionId: string | null;
  /** The account the chat last ran on. */
  from: string | null;
  /** The account selected for new runs; null while unknown. */
  to: string | null;
  list: ClaudeAccountList | undefined;
  /** The switch is still being saved, or Claude is still working: the question waits. */
  waiting: boolean;
};

/** Asks whether an open chat follows a switch of Claude account; the copy is made on the computer, never on the phone. */
export function useChatCarry({ sessionId, from, to, list, waiting }: ChatCarryOptions) {
  const { mutateAsync, isPending } = useCopyClaudeSession();
  const answer = useCarryStore((state) => state.answer);
  const forget = useCarryStore((state) => state.forget);
  const asking = useRef<Promise<boolean> | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const mismatch = Boolean(list && from && to && needsCarry(list, from, to));

  useEffect(() => {
    if (sessionId && from && from === to) forget(sessionId);
  }, [sessionId, from, to, forget]);

  /** Resolves to whether a message may go out; callers that ask while the question is open share its answer. */
  const ensure = useCallback((): Promise<boolean> => {
    if (asking.current) return asking.current;
    if (!mismatch || !sessionId || !from || !to || useCarryStore.getState().answered[sessionId] === to) return Promise.resolve(true);
    const ask = async () => {
      const choice = await choose(carryQuestion(from, to));
      if (choice === "cancel") return false;
      if (choice === "primary") {
        try {
          await mutateAsync({ sessionId, accountId: to });
        } catch (error) {
          showToast({ message: CARRY_COPY.failed(describeError(error)), tone: "danger" });
          return false;
        }
        showToast({ message: CARRY_COPY.copied(to), tone: "success" });
      }
      answer(sessionId, to);
      return true;
    };
    asking.current = ask().finally(() => {
      asking.current = null;
    });
    return asking.current;
  }, [mismatch, sessionId, from, to, mutateAsync, answer]);

  useEffect(() => {
    if (picked === null || picked !== to || waiting) return;
    setPicked(null);
    void ensure();
  }, [picked, to, waiting, ensure]);

  return { ensure, askAfterSwitch: setPicked, copying: isPending };
}
