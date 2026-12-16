import { create } from "zustand";
import { persist } from "zustand/middleware";
import { NO_PROJECT_KEY } from "../agents/constants";
import { CHATS_STORAGE_KEY, DEFAULT_CHAT_FILTERS } from "./chats-constants";
import type { ChatFilters, ChatGrouping, ChatStatus, ChatView } from "./chats-types";

interface ChatFiltersActions {
  setView(view: ChatView): void;
  setStatus(status: ChatStatus): void;
  setProject(project: string): void;
  setGrouping(grouping: ChatGrouping): void;
  setQuery(query: string): void;
  clearFilters(): void;
  showProjectChats(projectId: string | null): void;
}

export const useChatFilters = create<ChatFilters & ChatFiltersActions>()(
  persist(
    (set) => ({
      ...DEFAULT_CHAT_FILTERS,
      setView: (view) => set({ view }),
      setStatus: (status) => set({ status }),
      setProject: (project) => set({ project }),
      setGrouping: (grouping) => set({ grouping }),
      setQuery: (query) => set({ query }),
      clearFilters: () => set({ status: DEFAULT_CHAT_FILTERS.status, project: DEFAULT_CHAT_FILTERS.project, query: DEFAULT_CHAT_FILTERS.query }),
      showProjectChats: (projectId) => set({ view: "chats", status: DEFAULT_CHAT_FILTERS.status, project: projectId ?? NO_PROJECT_KEY, query: "" }),
    }),
    { name: CHATS_STORAGE_KEY, partialize: ({ view, grouping }) => ({ view, grouping }) },
  ),
);

export function resetChatFilters(): void {
  useChatFilters.setState(DEFAULT_CHAT_FILTERS);
}
