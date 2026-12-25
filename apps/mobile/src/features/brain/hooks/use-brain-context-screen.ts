import { useCallback, useMemo, useState } from "react";
import type { BrainContextDetail } from "@tesseract/protocol";
import { CheckIcon, PencilSimpleIcon, TrashIcon, XIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import { showToast } from "@/components/ui/toast";
import { useChatNavigation } from "@/features/chats/hooks/use-chat-navigation";
import { useProjectLabel } from "@/features/sandbox/hooks/use-project-names";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { describeError } from "@/features/sandbox/utils/errors";
import { confirm } from "@/lib/confirm";

import { BRAIN_CONTEXT_COPY, BRAIN_EDITOR_COPY, BRAIN_TOAST_COPY } from "../utils/content";
import { canRefresh, isNotFound, isWriting } from "../utils/contexts";
import { EMPTY_FIELDS } from "../utils/draft";
import { useBrainEditor } from "./use-brain-editor";
import { useBrainSummaries, useCreateBrainContext, useDeleteBrainContext, useUpdateBrainContext } from "./use-brain-mutations";
import { useBrainNavigation } from "./use-brain-navigation";
import { useBrainContext } from "./use-brain-queries";

const report = (what: string, error: unknown) => showToast({ message: `${what}: ${describeError(error)}`, tone: "danger" });

/** One context: reading it, editing it, updating it from its chat and starting a chat with it. */
export function useBrainContextScreen(contextId: string) {
  const nav = useBrainNavigation();
  const { agentRun } = useSandboxNavigation();
  const { resume } = useChatNavigation();
  const projectName = useProjectLabel();
  const query = useBrainContext(contextId);
  const { refreshing, refresh: reload } = useSandboxRefresh();
  const [editing, setEditing] = useState(false);
  /** Outlives the context, so unsaved changes still have something to stand on once it is deleted elsewhere. */
  const [last, setLast] = useState<BrainContextDetail | null>(null);
  if (query.data && query.data !== last) setLast(query.data);
  const context = query.data ?? last;
  const gone = !query.data && isNotFound(query.error);
  const editor = useBrainEditor(context ?? EMPTY_FIELDS);
  const { mutateAsync: updateContext, isPending: updating } = useUpdateBrainContext();
  const { mutateAsync: createContext, isPending: creating } = useCreateBrainContext();
  const { mutateAsync: deleteContext, isPending: deleting } = useDeleteBrainContext();
  const summaries = useBrainSummaries();
  const saving = updating || creating;
  const writing = context ? isWriting(context) && !gone : false;
  const { fields, dirty, complete, changes, discard, reset, release } = editor;
  const { refetch } = query;

  const save = useCallback(async () => {
    if (saving) return;
    if (!dirty && !gone) return setEditing(false);
    try {
      if (gone) {
        const copy = await createContext({ title: fields.title.trim(), content: fields.content.trim(), projectId: fields.projectId });
        release();
        nav.replaceWith(copy.id);
        return;
      }
      await updateContext({ contextId, ...changes() });
      reset();
      setEditing(false);
    } catch (error) {
      report(BRAIN_EDITOR_COPY.saveFailed, error);
      if (isNotFound(error)) void refetch();
    }
  }, [saving, dirty, gone, createContext, fields, release, nav, updateContext, contextId, changes, reset, refetch]);

  const cancel = useCallback(async () => {
    if (await discard()) setEditing(false);
  }, [discard]);

  const remove = useCallback(async () => {
    const ok = await confirm({
      title: BRAIN_CONTEXT_COPY.deleteTitle,
      message: BRAIN_CONTEXT_COPY.deleteMessage,
      confirmLabel: BRAIN_CONTEXT_COPY.delete,
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteContext(contextId);
      nav.back();
    } catch (error) {
      report(BRAIN_CONTEXT_COPY.deleteFailed, error);
    }
  }, [deleteContext, contextId, nav]);

  const { refresh } = summaries;
  const title = context?.title ?? "";
  const update = useCallback(() => {
    refresh(contextId).catch((error: unknown) => showToast({ message: BRAIN_TOAST_COPY.updateFailed(title, describeError(error)), tone: "danger" }));
  }, [refresh, contextId, title]);

  const sourceRunId = context?.sourceRunId ?? null;
  const sourceSessionId = context?.sourceSessionId ?? null;
  const openSource = useMemo(() => {
    if (sourceRunId) return () => agentRun(sourceRunId);
    return sourceSessionId ? () => resume(sourceSessionId) : null;
  }, [sourceRunId, sourceSessionId, agentRun, resume]);

  /** A deleted context only stays open for what the user has not saved. */
  const editorOpen = editing && context !== null && (!gone || dirty);
  const canSave = complete || (!gone && fields.title.trim().length > 0 && !("content" in changes()));
  const headerActions = useMemo<HeaderAction[]>(() => {
    if (editorOpen) {
      return [
        { id: "cancel", icon: XIcon, label: BRAIN_EDITOR_COPY.cancel, onPress: () => void cancel(), disabled: saving },
        { id: "save", icon: CheckIcon, label: BRAIN_EDITOR_COPY.save, onPress: () => void save(), disabled: writing || !canSave, loading: saving },
      ];
    }
    if (!context || gone) return [];
    return [
      { id: "edit", icon: PencilSimpleIcon, label: BRAIN_CONTEXT_COPY.edit, onPress: () => setEditing(true), disabled: writing },
      { id: "delete", icon: TrashIcon, label: BRAIN_CONTEXT_COPY.delete, onPress: () => void remove(), loading: deleting },
    ];
  }, [editorOpen, cancel, saving, save, writing, canSave, context, gone, remove, deleting]);

  return {
    nav,
    context: gone && !editorOpen ? null : context,
    editor: editorOpen ? editor : null,
    gone,
    writing,
    saving,
    error: query.error && !context ? describeError(query.error) : null,
    retry: () => void refetch(),
    project: projectName(context?.projectId ?? null),
    openSource,
    update: context && canRefresh(context) ? update : null,
    updating: summaries.refreshingId === contextId,
    startChat: () => context && nav.startChat(context),
    headerActions,
    refreshing,
    reload,
  };
}

export type BrainContextScreenState = ReturnType<typeof useBrainContextScreen>;
