import { useCallback, useMemo } from "react";
import { ApiError } from "@tesseract/client";
import { withActionChoice, type AgentRunChoice, type VerdictChat } from "@tesseract/protocol";
import { PlusIcon, TrashIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import { showToast } from "@/components/ui/toast";
import { useForkOrigin } from "@/features/chats/hooks/use-fork-origin";
import { useProjectLabel } from "@/features/sandbox/hooks/use-project-names";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { describeError } from "@/features/sandbox/utils/errors";
import { confirm } from "@/lib/confirm";

import { VERDICT_COPY } from "../utils/content";
import { failureReason, isActiveVerdict, retryableChats, runLabel, verdictProgress } from "../utils/progress";
import { verdictStateMeta } from "../utils/status";
import { useCancelVerdict, useDeleteVerdict, useRetryVerdict, useRunVerdict, useUpdateVerdict } from "./use-verdict-mutations";
import { useVerdictNavigation } from "./use-verdict-navigation";
import { useVerdict } from "./use-verdict-queries";

const reportFailure = (error: unknown) =>
  showToast({ message: `${VERDICT_COPY.actionFailed}: ${describeError(error)}`, tone: "danger" });

/** One verdict: its chats, its follow-ups and what can still be done with it. */
export function useVerdictScreen(verdictId: string) {
  const nav = useVerdictNavigation();
  const sandboxNav = useSandboxNavigation();
  const projectName = useProjectLabel();
  const forkOf = useForkOrigin();
  const query = useVerdict(verdictId);
  const cancel = useCancelVerdict();
  const run = useRunVerdict();
  const retry = useRetryVerdict();
  const remove = useDeleteVerdict();
  const { mutateAsync: updateVerdict, isPending: updating } = useUpdateVerdict();
  const { refreshing, refresh } = useSandboxRefresh();
  const verdict = query.data;
  const active = verdict ? isActiveVerdict(verdict) : false;
  const { back, create } = nav;

  const openChat = useCallback((chat: VerdictChat) => sandboxNav.agentRun(chat.agentRunId), [sandboxNav]);

  const runNow = useCallback(() => {
    run.mutateAsync(verdictId).catch(reportFailure);
  }, [run, verdictId]);

  const retryChats = useCallback(() => {
    retry.mutateAsync(verdictId).catch(reportFailure);
  }, [retry, verdictId]);

  const openRun = useCallback((runId: string) => sandboxNav.agentRun(runId), [sandboxNav]);

  const actions = verdict?.actions;
  const chooseAgent = useCallback(
    (index: number, choice: AgentRunChoice) => {
      if (actions) updateVerdict({ verdictId, actions: withActionChoice(actions, index, choice) }).catch(reportFailure);
    },
    [actions, updateVerdict, verdictId],
  );

  const stop = useCallback(async () => {
    const ok = await confirm({ title: VERDICT_COPY.cancelTitle, message: VERDICT_COPY.cancelMessage, confirmLabel: VERDICT_COPY.cancel, cancelLabel: VERDICT_COPY.keep, destructive: true });
    if (ok) await cancel.mutateAsync(verdictId).catch(reportFailure);
  }, [cancel, verdictId]);

  const { mutateAsync: deleteVerdict, isPending: deleting } = remove;
  const del = useCallback(async () => {
    const ok = await confirm({ title: VERDICT_COPY.deleteTitle, message: VERDICT_COPY.deleteMessage, confirmLabel: VERDICT_COPY.delete, destructive: true });
    if (!ok) return;
    try {
      await deleteVerdict(verdictId);
      back();
    } catch (error) {
      reportFailure(error);
    }
  }, [deleteVerdict, verdictId, back]);

  const headerActions = useMemo<HeaderAction[]>(
    () => [
      { id: "create", icon: PlusIcon, label: VERDICT_COPY.create, onPress: () => create() },
      ...(verdict ? [{ id: "delete", icon: TrashIcon, label: VERDICT_COPY.delete, onPress: () => void del(), loading: deleting }] : []),
    ],
    [verdict, create, del, deleting],
  );

  return {
    verdict,
    progress: verdict ? verdictProgress(verdict) : null,
    state: verdict ? verdictStateMeta(verdict.state) : null,
    active,
    canEdit: verdict?.state === "watching",
    canRun: verdict ? verdict.state === "watching" || (!active && verdict.actions.length > 0) : false,
    runLabel: verdict ? runLabel(verdict) : VERDICT_COPY.runNow,
    retryable: verdict ? retryableChats(verdict) : 0,
    failure: verdict ? failureReason(verdict) : null,
    retryChats,
    retrying: retry.isPending,
    openRun,
    missing: !verdict && query.error instanceof ApiError && query.error.status === 404,
    error: query.error ? describeError(query.error) : null,
    retry: () => void query.refetch(),
    projectName,
    forkOf,
    openChat,
    runNow,
    running: run.isPending,
    chooseAgent,
    updating,
    cancel: () => void stop(),
    cancelling: cancel.isPending,
    headerActions,
    back,
    refreshing,
    refresh,
  };
}

export type VerdictScreenState = ReturnType<typeof useVerdictScreen>;
