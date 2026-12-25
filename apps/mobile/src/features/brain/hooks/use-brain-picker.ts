import { useCallback, useMemo, useRef, useState } from "react";
import type { BrainContext } from "@tesseract/protocol";

import { useProjectLabel } from "@/features/sandbox/hooks/use-project-names";
import { useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { describeError } from "@/features/sandbox/utils/errors";

import { BRAIN_COPY, BRAIN_PICKER_COPY } from "../utils/content";
import { confidentialProjectIds, contextBadge, contextDetail, hasText, isFromChat, isNotFound, isWriting, searchContexts, updatableContexts } from "../utils/contexts";
import { useBrainSummaries } from "./use-brain-mutations";
import { useBrainNavigation } from "./use-brain-navigation";
import { useBrainContexts } from "./use-brain-queries";
import type { ComposerBrainState } from "./use-composer-brain";

export type PickableContext = {
  id: string;
  title: string;
  detail: string;
  project: string;
  badge: ReturnType<typeof contextBadge>;
  selected: boolean;
  disabled: boolean;
};

export type PickableSection = { key: string; title: string; data: PickableContext[] };

type BrainPickerOptions = { brain: ComposerBrainState; projectId: string | null; visible: boolean; onClose: () => void };

/** What the brain button opens: contexts for the next message, and saving the open chat. */
export function useBrainPicker({ brain, projectId, visible, onClose }: BrainPickerOptions) {
  const nav = useBrainNavigation();
  const projectName = useProjectLabel();
  const projects = useProjects();
  const list = useBrainContexts(visible);
  const summaries = useBrainSummaries();
  const [shown, setShown] = useState(visible);
  const [query, setQuery] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const leaving = useRef(false);
  const { data } = list;
  const { chat, used, picked, full } = brain;
  const { save, refresh, saving, refreshingId } = summaries;

  if (visible !== shown) {
    setShown(visible);
    setQuery("");
    setFailure(null);
  }

  const sections = useMemo<PickableSection[]>(() => {
    const confidential = confidentialProjectIds(projects.data);
    const usedIds = new Set(used.map(({ id }) => id));
    const toItem = (context: BrainContext): PickableContext => {
      const selected = picked.some(({ id }) => id === context.id);
      const blocked = context.projectId !== projectId && context.projectId !== null && confidential.has(context.projectId);
      return {
        id: context.id,
        title: context.title,
        detail: blocked ? BRAIN_PICKER_COPY.confidential : contextDetail(context),
        project: projectName(context.projectId) ?? BRAIN_COPY.general,
        badge: contextBadge(context) ?? (usedIds.has(context.id) ? { label: BRAIN_PICKER_COPY.inChat, tone: "neutral" } : null),
        selected,
        disabled: !selected && (blocked || full || !hasText(context)),
      };
    };
    const found = searchContexts(data ?? [], query, projectName);
    const here = projectId === null ? [] : found.filter((context) => context.projectId === projectId);
    const others = found.filter((context) => projectId === null || context.projectId !== projectId);
    return [
      { key: "here", title: BRAIN_PICKER_COPY.thisProject, data: here.map(toItem) },
      { key: "others", title: projectId === null ? BRAIN_PICKER_COPY.all : BRAIN_PICKER_COPY.others, data: others.map(toItem) },
    ].filter((section) => section.data.length > 0);
  }, [projects.data, used, picked, projectId, projectName, full, data, query]);

  const unsupported = !data && isNotFound(list.error);
  const source = unsupported ? null : (chat?.source ?? null);
  const summarizing = Boolean(chat && data?.some((context) => isWriting(context) && !hasText(context) && isFromChat(context, chat)));

  const attempt = useCallback((work: Promise<unknown>) => {
    setFailure(null);
    work.catch((error: unknown) => setFailure(describeError(error)));
  }, []);
  const saveChat = useCallback(() => {
    if (source) attempt(save(source));
  }, [source, attempt, save]);
  const updates = useMemo(
    () =>
      chat && source
        ? updatableContexts(data ?? [], chat)
            .filter((context) => !(isWriting(context) && !hasText(context)))
            .map((context) => ({
              id: context.id,
              title: context.title,
              writing: isWriting(context),
              busy: refreshingId === context.id,
              onPress: () => attempt(refresh(context.id, source)),
            }))
        : [],
    [chat, source, data, refreshingId, attempt, refresh],
  );

  const openBrain = useCallback(() => {
    leaving.current = true;
    onClose();
  }, [onClose]);
  const onDismissed = useCallback(() => {
    if (leaving.current) nav.list();
    leaving.current = false;
  }, [nav]);

  return {
    query,
    setQuery,
    sections,
    toggle: brain.toggle,
    count: picked.length,
    full,
    save: source ? { onPress: saveChat, busy: saving, summarizing } : null,
    updates,
    failure,
    dismissFailure: () => setFailure(null),
    openBrain,
    onDismissed,
    loading: list.isLoading,
    unsupported,
    error: list.error && !data ? describeError(list.error) : null,
    retry: () => void list.refetch(),
    empty: (data?.length ?? 0) === 0,
  };
}

export type BrainPickerState = ReturnType<typeof useBrainPicker>;
