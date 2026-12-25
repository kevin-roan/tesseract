import { useMemo, useState } from "react";
import { ALL_PROJECTS_KEY } from "../../agents/constants";
import type { ProjectNames } from "../../agents/model";
import { CHAT_PICKER_STATUSES } from "../constants";
import { CHAT_PICKER_LABELS as L } from "../labels";
import { chatProjectChoices, filterChatChoices, pinnedFirst } from "../model";
import type { ChatChoice, ChatPickerFilters } from "../types";

export function useChatPicker(choices: readonly ChatChoice[], names: ProjectNames, initialProject: string | null, selected: readonly string[]) {
  const [filters, setFilters] = useState<ChatPickerFilters>({ status: "all", project: initialProject ?? ALL_PROJECTS_KEY, query: "" });
  const [pinned] = useState(selected);
  const ordered = useMemo(() => pinnedFirst(choices, pinned), [choices, pinned]);
  const { chats, counts } = useMemo(() => filterChatChoices(ordered, filters, names), [ordered, filters, names]);
  const projects = useMemo(() => chatProjectChoices(choices, filters.project, names), [choices, filters.project, names]);
  const statuses = CHAT_PICKER_STATUSES.map((id) => ({ id, label: L.statusCount(L.statuses[id], counts[id]) }));
  return {
    filters,
    chats,
    projects,
    statuses,
    showProject: filters.project === ALL_PROJECTS_KEY,
    setFilter: (patch: Partial<ChatPickerFilters>) => setFilters((current) => ({ ...current, ...patch })),
  };
}
