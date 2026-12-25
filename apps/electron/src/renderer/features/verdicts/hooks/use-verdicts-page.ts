import type { Verdict } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigateTo, usePageParams } from "../../../app/navigation";
import { VERDICT_FOCUS_CLEAR_MS } from "../constants";
import { useVerdictDialog } from "../dialog-store";
import { groupVerdicts } from "../model";
import { useChatSelection } from "../selection-store";
import { useExpandedVerdicts } from "./use-expanded-verdicts";
import { useVerdictActions } from "./use-verdict-actions";
import { useVerdicts } from "./use-verdicts";

export interface VerdictsPageParams {
  verdictId?: string;
  create?: boolean;
}

export type VerdictsPageStatus = "loading" | "error" | "empty" | "content";

export function useVerdictsPage() {
  const query = useVerdicts();
  const actions = useVerdictActions();
  const navigateTo = useNavigateTo();
  const { params, at } = usePageParams<VerdictsPageParams>();
  const { openCreate, openEdit } = useVerdictDialog();
  const { expandedIds, expand, toggleExpanded } = useExpandedVerdicts();
  const [focusId, setFocusId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Verdict | null>(null);

  const create = useCallback(() => openCreate(useChatSelection.getState().selection.ids), [openCreate]);

  useEffect(() => {
    if (params?.verdictId) {
      setFocusId(params.verdictId);
      expand(params.verdictId);
    }
    if (params?.create) create();
  }, [at, params, create, expand]);

  useEffect(() => {
    if (!focusId) return;
    const timer = setTimeout(() => setFocusId(null), VERDICT_FOCUS_CLEAR_MS);
    return () => clearTimeout(timer);
  }, [focusId]);

  const groups = useMemo(() => groupVerdicts(query.verdicts ?? []), [query.verdicts]);
  const status: VerdictsPageStatus =
    query.verdicts === null ? (query.error ? "error" : "loading") : query.verdicts.length === 0 ? "empty" : "content";

  return {
    status,
    error: query.error?.message ?? null,
    groups,
    focusId,
    expandedIds,
    toggleExpanded,
    refresh: query.refresh,
    create,
    edit: openEdit,
    openChat: useCallback((runId: string) => navigateTo("agents", { runId }), [navigateTo]),
    runNow: actions.runNow,
    retryChats: actions.retryChats,
    cancel: actions.cancel,
    chooseAgent: actions.chooseAgent,
    pendingDelete,
    requestDelete: setPendingDelete,
    closeDelete: useCallback(() => setPendingDelete(null), []),
    confirmDelete: useCallback(() => {
      if (pendingDelete) void actions.remove(pendingDelete.id);
      setPendingDelete(null);
    }, [actions, pendingDelete]),
  };
}

export type VerdictsPageModel = ReturnType<typeof useVerdictsPage>;
