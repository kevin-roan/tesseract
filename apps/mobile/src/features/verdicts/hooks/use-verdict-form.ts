import { useCallback, useMemo, useRef, useState } from "react";

import { showToast } from "@/components/ui/toast";
import { useConversations } from "@/features/chats/hooks/use-conversations";
import { conversationGroupKey, conversationPlace } from "@/features/chats/utils/conversations";
import type { ForkOrigin } from "@/features/chats/utils/forks";
import { describeError } from "@/features/sandbox/utils/errors";

import { DRAFT_CHAT_LIMIT } from "../utils/constants";
import { VERDICT_FORM_COPY } from "../utils/content";
import {
  defaultDraft,
  draftAction,
  isDraftComplete,
  moveAction,
  toCreateVerdict,
  type ActionPreset,
  type DraftAction,
  type NotifyKey,
  type VerdictDraft,
} from "../utils/form";
import { sharedValue } from "../utils/picker";
import { toggleRunId } from "../utils/selection";
import { useVerdictChatPicker } from "./use-verdict-chat-picker";
import { useCreateVerdict } from "./use-verdict-mutations";
import { useVerdictNavigation } from "./use-verdict-navigation";

export type DraftChat = { runId: string; title: string; place: string | null; groupKey: string | null; running: boolean; fork: ForkOrigin | null };

/** The new-verdict form: the chats to watch, notifications and follow-up steps. */
export function useVerdictForm(runIds: readonly string[]) {
  const nav = useVerdictNavigation();
  const conversations = useConversations();
  const create = useCreateVerdict();
  const [draft, setDraft] = useState<VerdictDraft>(() => defaultDraft(runIds));
  const [chatsExpanded, setChatsExpanded] = useState(false);
  const nextKey = useRef(0);
  const { items, projectName } = conversations;

  const chats = useMemo<DraftChat[]>(() => {
    const byRun = new Map(items.flatMap((item) => (item.runId ? [[item.runId, item] as const] : [])));
    return draft.runIds.map((runId) => {
      const item = byRun.get(runId);
      return {
        runId,
        title: item?.title ?? runId,
        place: item ? conversationPlace(item, projectName) : null,
        groupKey: item ? conversationGroupKey(item) : null,
        running: item?.state === "running",
        fork: item?.fork ?? null,
      };
    });
  }, [items, projectName, draft.runIds]);
  const sharedProject = sharedValue(chats.map((chat) => chat.groupKey));
  const sharedPlace = sharedProject === null ? null : (chats[0]?.place ?? null);
  const toggleChatsExpanded = useCallback(() => setChatsExpanded((expanded) => !expanded), []);

  const patch = useCallback((change: Partial<VerdictDraft>) => setDraft((current) => ({ ...current, ...change })), []);

  const setName = useCallback((name: string) => patch({ name }), [patch]);
  const setRequireSuccess = useCallback((requireSuccess: boolean) => patch({ requireSuccess }), [patch]);
  const setNotify = useCallback(
    (key: NotifyKey, value: boolean) => setDraft((current) => ({ ...current, notify: { ...current.notify, [key]: value } })),
    [],
  );
  const toggleChat = useCallback(
    (runId: string) => setDraft((current) => ({ ...current, runIds: toggleRunId(current.runIds, runId) })),
    [],
  );
  const picker = useVerdictChatPicker({ conversations, runIds: draft.runIds, initialProject: sharedProject, onToggle: toggleChat });
  const addAction = useCallback((preset: ActionPreset) => {
    const key = `action-${nextKey.current++}`;
    setDraft((current) => ({ ...current, actions: [...current.actions, draftAction(preset, key)] }));
  }, []);
  const updateAction = useCallback(
    (key: string, change: Partial<Omit<DraftAction, "key" | "preset">>) =>
      setDraft((current) => ({
        ...current,
        actions: current.actions.map((action) => (action.key === key ? { ...action, ...change } : action)),
      })),
    [],
  );
  const shiftAction = useCallback(
    (key: string, delta: number) =>
      setDraft((current) => ({
        ...current,
        actions: moveAction(current.actions, current.actions.findIndex((action) => action.key === key), delta),
      })),
    [],
  );
  const removeAction = useCallback(
    (key: string) => setDraft((current) => ({ ...current, actions: current.actions.filter((action) => action.key !== key) })),
    [],
  );

  const complete = isDraftComplete(draft);
  const { mutateAsync, isPending } = create;
  const submit = useCallback(async () => {
    if (!complete || isPending) return;
    try {
      const verdict = await mutateAsync(toCreateVerdict(draft));
      nav.replaceWith(verdict.id);
    } catch (error) {
      showToast({ message: `${VERDICT_FORM_COPY.createFailed}: ${describeError(error)}`, tone: "danger" });
    }
  }, [complete, isPending, mutateAsync, draft, nav]);

  return {
    draft,
    chats,
    visibleChats: chatsExpanded ? chats : chats.slice(0, DRAFT_CHAT_LIMIT),
    foldable: chats.length > DRAFT_CHAT_LIMIT,
    chatsExpanded,
    toggleChatsExpanded,
    /** Where every chat happened; null when they span several places. */
    sharedPlace,
    setName,
    setNotify,
    setRequireSuccess,
    toggleChat,
    picker,
    addAction,
    updateAction,
    shiftAction,
    removeAction,
    complete,
    incomplete: draft.runIds.length > 0 && !complete,
    saving: isPending,
    submit,
    close: nav.back,
  };
}

export type VerdictFormState = ReturnType<typeof useVerdictForm>;
