import { useCallback, useMemo, useState } from "react";
import { useAgentsUi } from "../../agents/store";
import { draftPicks, mergePicks, togglePick } from "../model";
import type { BrainDraftPick, BrainPick } from "../types";
import { useBrainContexts } from "./use-brain-contexts";
import { useBrainProjects } from "./use-brain-projects";

/** The contexts that go out with a composer's next message. */
export interface BrainDraft {
  picks: readonly BrainDraftPick[];
  ids: string[];
  hasItems: boolean;
  /** One of them cannot be sent. */
  blocked: boolean;
  toggle(pick: BrainPick): void;
  add(picks: readonly BrainPick[]): void;
  remove(id: string): void;
  clear(): void;
}

type ChangePicks = (change: (picks: readonly BrainPick[]) => readonly BrainPick[]) => void;

const NO_PICKS: readonly BrainPick[] = [];

function useDraftOf(picked: readonly BrainPick[], change: ChangePicks, projectId: string | null): BrainDraft {
  const { contexts, settled } = useBrainContexts(picked.length > 0);
  const { confidential } = useBrainProjects();
  const picks = useMemo(() => draftPicks(picked, settled ? contexts : null, projectId, confidential), [picked, settled, contexts, projectId, confidential]);
  const actions = useMemo(
    () => ({
      toggle: (pick: BrainPick) => change((current) => togglePick(current, pick)),
      add: (added: readonly BrainPick[]) => change((current) => (added.length > 0 ? mergePicks(added, current) : current)),
      remove: (id: string) => change((current) => current.filter((pick) => pick.id !== id)),
      clear: () => change((current) => (current.length > 0 ? NO_PICKS : current)),
    }),
    [change],
  );
  return useMemo(
    () => ({ picks, ids: picks.map(({ id }) => id), hasItems: picks.length > 0, blocked: picks.some(({ problem }) => problem !== null), ...actions }),
    [picks, actions],
  );
}

/** Picks of one composer, gone with it. */
export function useBrainDraft(projectId: string | null): BrainDraft {
  const [picked, setPicked] = useState<readonly BrainPick[]>(NO_PICKS);
  return useDraftOf(picked, setPicked, projectId);
}

/** Picks of the new chat, part of its draft. */
export function useNewChatBrain(): BrainDraft {
  const picked = useAgentsUi((state) => state.draft.brainContexts);
  const projectId = useAgentsUi((state) => state.draft.projectId);
  const change = useCallback<ChangePicks>((update) => {
    const { draft, setDraft } = useAgentsUi.getState();
    setDraft({ brainContexts: update(draft.brainContexts) });
  }, []);
  return useDraftOf(picked, change, projectId || null);
}
