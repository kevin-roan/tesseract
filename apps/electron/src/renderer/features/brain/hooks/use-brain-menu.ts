import type { BrainContext } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeError } from "../../../app/connection";
import { rectAnchor, type AnchorRect } from "../../../components/ActionMenu";
import { BRAIN_MAX_PICKS } from "../constants";
import { BRAIN_LABELS, BRAIN_MENU_LABELS as L } from "../labels";
import { brainProjectName, contextProblem, isSavingChat, searchContexts, splitByProject, updatableContexts } from "../model";
import type { BrainChat } from "../types";
import { useBrainActions } from "./use-brain-actions";
import { useBrainContexts } from "./use-brain-contexts";
import type { BrainDraft } from "./use-brain-draft";
import { useBrainProjects } from "./use-brain-projects";
import { useOpenBrain } from "./use-open-brain";

export interface BrainMenuEntry {
  context: BrainContext;
  meta: string | null;
  /** The meta line names a project. */
  redactMeta: boolean;
  picked: boolean;
  disabled: boolean;
}

export interface BrainMenuSection {
  id: string;
  title: string;
  entries: BrainMenuEntry[];
}

export interface BrainMenuAction {
  id: string;
  label: string;
  icon: "add" | "refresh" | "brain";
  disabled?: boolean;
  run(): void;
}

export interface BrainMenuOptions {
  draft: BrainDraft;
  projectId: string | null;
  chat: BrainChat | null;
}

export function useBrainMenu({ draft, projectId, chat }: BrainMenuOptions) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [query, setQuery] = useState("");
  const isOpen = anchor !== null;
  const { contexts, error, outdated, refresh } = useBrainContexts(isOpen);
  const { names, confidential } = useBrainProjects();
  const actions = useBrainActions();
  const openBrain = useOpenBrain();

  const close = useCallback(() => setAnchor(null), []);
  const toggle = useCallback(() => {
    const trigger = triggerRef.current;
    if (isOpen || !trigger) return setAnchor(null);
    setQuery("");
    setAnchor(rectAnchor(trigger.getBoundingClientRect()));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  const full = draft.picks.length >= BRAIN_MAX_PICKS;
  const sections = useMemo<BrainMenuSection[]>(() => {
    const picked = new Set(draft.ids);
    const used = new Set(chat?.used.map(({ id }) => id));
    const entry = (context: BrainContext, foreign: boolean): BrainMenuEntry => {
      const problem = contextProblem(context, projectId, confidential);
      const isPicked = picked.has(context.id);
      const note = problem ?? (used.has(context.id) ? L.used : null);
      return {
        context,
        meta: note ?? (foreign ? brainProjectName(context.projectId, names) : null),
        redactMeta: note === null && context.projectId !== null,
        picked: isPicked,
        disabled: !isPicked && (problem !== null || full),
      };
    };
    const { own, others } = splitByProject(searchContexts(contexts ?? [], query, names), projectId);
    return [
      { id: "own", title: projectId === null ? BRAIN_LABELS.general : L.thisProject, entries: own.map((context) => entry(context, false)) },
      { id: "others", title: L.others, entries: others.map((context) => entry(context, true)) },
    ].filter(({ entries }) => entries.length > 0);
  }, [contexts, query, names, projectId, confidential, draft.ids, chat, full]);

  const menuActions = useMemo<BrainMenuAction[]>(() => {
    const then = (run: () => void) => () => {
      close();
      run();
    };
    const source = outdated ? null : (chat?.source ?? null);
    const saving = chat !== null && isSavingChat(contexts ?? [], chat);
    return [
      ...(source ? [{ id: "save", label: saving ? L.savingChat : L.saveChat, icon: "add" as const, disabled: saving, run: then(() => void actions.saveChat(source)) }] : []),
      ...(source && chat
        ? updatableContexts(contexts ?? [], chat, confidential).map((context) => ({
            id: `update:${context.id}`,
            label: L.update(context.title),
            icon: "refresh" as const,
            run: then(() => void actions.refresh(context, source)),
          }))
        : []),
      { id: "open", label: L.open, icon: "brain", run: then(() => openBrain()) },
    ];
  }, [chat, contexts, outdated, confidential, actions, openBrain, close]);

  return {
    triggerRef,
    searchRef,
    anchor,
    isOpen,
    toggle,
    close,
    query,
    setQuery,
    sections,
    actions: menuActions,
    /** Shown in place of the list. */
    message: outdated ? L.outdated : contexts ? (contexts.length === 0 ? L.empty : sections.length === 0 ? BRAIN_LABELS.noMatches(query.trim()) : null) : error ? describeError(error) : null,
    loading: contexts === null && error === null,
    retry: contexts === null && error !== null ? refresh : null,
    searchable: contexts !== null && contexts.length > 0,
    limit: full ? L.limit(BRAIN_MAX_PICKS) : null,
    usedCount: chat?.used.length ?? 0,
  };
}

export type BrainMenuModel = ReturnType<typeof useBrainMenu>;
