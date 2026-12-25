import { create } from "zustand";
import type { ClaudeSession, DeleteAgentRuns } from "@tesseract/protocol";
import { ALL_PROJECTS_KEY, NO_PROJECT_KEY, type AgentFilter, type DetailView } from "./constants";
import type { BrainPick } from "../brain/types";
import type { AgentChoice } from "./providers";

export interface NewDraft {
  prompt: string;
  projectId: string;
  /** What the user picked; null follows the default provider. */
  choice: AgentChoice | null;
  brainContexts: readonly BrainPick[];
  /** The chat starts marked for the user to check. */
  needsMe: boolean;
}

export interface PendingDelete {
  body: DeleteAgentRuns;
  ids: readonly string[];
  count: number;
}

export interface AgentsUiState {
  filter: AgentFilter;
  projectFilter: string;
  view: DetailView;
  selectedRunId: string | null;
  /** The chat shown by the `session` view: one started outside Tesseract, without a run. */
  selectedSession: ClaudeSession | null;
  /** The run just started from a composer: its conversation opens with the caret in the reply box. */
  startedRunId: string | null;
  draft: NewDraft;
  focusToken: number;
  selectToken: number;
  pendingDelete: PendingDelete | null;
}

export interface AgentsUiActions {
  setFilter(filter: AgentFilter): void;
  setProjectFilter(projectFilter: string): void;
  select(runId: string): void;
  selectStarted(runId: string): void;
  selectSession(session: ClaudeSession): void;
  openNew(draft?: Partial<NewDraft>): void;
  closeDetail(): void;
  setDraft(patch: Partial<NewDraft>): void;
  resetDraft(): void;
  setPendingDelete(pending: PendingDelete | null): void;
}

export const EMPTY_DRAFT: NewDraft = { prompt: "", projectId: NO_PROJECT_KEY, choice: null, brainContexts: [], needsMe: false };

export const INITIAL_AGENTS_UI: AgentsUiState = {
  filter: "all",
  projectFilter: ALL_PROJECTS_KEY,
  view: "empty",
  selectedRunId: null,
  selectedSession: null,
  startedRunId: null,
  draft: EMPTY_DRAFT,
  focusToken: 0,
  selectToken: 0,
  pendingDelete: null,
};

export const useAgentsUi = create<AgentsUiState & AgentsUiActions>((set) => ({
  ...INITIAL_AGENTS_UI,
  setFilter: (filter) => set({ filter }),
  setProjectFilter: (projectFilter) => set({ projectFilter }),
  select: (runId) => set((state) => ({ selectedRunId: runId, startedRunId: null, view: "conversation", selectToken: state.selectToken + 1 })),
  selectStarted: (runId) => set((state) => ({ selectedRunId: runId, startedRunId: runId, view: "conversation", selectToken: state.selectToken + 1 })),
  selectSession: (selectedSession) => set((state) => ({ selectedSession, selectedRunId: null, startedRunId: null, view: "session", selectToken: state.selectToken + 1 })),
  openNew: (draft) =>
    set((state) => ({
      view: "new",
      selectedRunId: null,
      draft: draft ? { ...state.draft, ...draft } : state.draft,
      focusToken: state.focusToken + 1,
    })),
  closeDetail: () => set({ view: "empty", selectedRunId: null }),
  setDraft: (patch) => set((state) => ({ draft: { ...state.draft, ...patch } })),
  resetDraft: () => set((state) => ({ draft: { ...EMPTY_DRAFT, choice: state.draft.choice } })),
  setPendingDelete: (pendingDelete) => set({ pendingDelete }),
}));

export function resetAgentsUi(): void {
  useAgentsUi.setState(INITIAL_AGENTS_UI);
}
