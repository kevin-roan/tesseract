import { conversationGroupKey, conversationPlace, filterConversations, type Conversation } from "@/features/chats/utils/conversations";
import { CHATS_TAB_COPY } from "@/features/chats/utils/content";

import { VERDICT_PICKER_COPY } from "./content";
import { canSelect } from "./selection";

export type PickerStatus = keyof typeof VERDICT_PICKER_COPY.statuses;
export type PickerFilters = { status: PickerStatus; project: string | null; query: string };

type ProjectName = (projectId: string | null) => string | null;

export const ALL_PROJECTS_ID = "all";

const PICKER_STATUSES: readonly PickerStatus[] = ["all", "running", "completed", "errored"];

const isRunning = (item: Pick<Conversation, "state">) => item.state === "running";

const isErrored = (item: Pick<Conversation, "state">) => item.state === "failed";

function matchesStatus(item: Conversation, status: PickerStatus): boolean {
  if (status === "all") return true;
  if (status === "running") return isRunning(item);
  if (status === "errored") return isErrored(item);
  return !isRunning(item) && !isErrored(item);
}

/** The value every entry has; null when they differ or there are none. */
export function sharedValue<T>(values: readonly (T | null)[]): T | null {
  const [first = null] = values;
  return values.every((value) => value === first) ? first : null;
}

/** The chats matching the filters, running ones first, and how many each status would show under the same project and search. */
export function filterPickable(items: readonly Conversation[], { status, project, query }: PickerFilters, projectName: ProjectName) {
  const pool = filterConversations(items, { filter: "all", projectId: project, query, projectName }).filter(canSelect);
  const matches = pool.filter((item) => matchesStatus(item, status));
  return {
    chats: [...matches.filter(isRunning), ...matches.filter((item) => !isRunning(item))],
    statuses: PICKER_STATUSES.map((value) => ({
      value,
      label: VERDICT_PICKER_COPY.statuses[value],
      count: pool.filter((item) => matchesStatus(item, value)).length,
    })),
  };
}

/** The places the chats that can be watched happened in, one entry each. */
export function pickerProjects(items: readonly Conversation[], projectName: ProjectName): { id: string; label: string }[] {
  const labels = new Map<string, string>();
  for (const item of items.filter(canSelect)) {
    labels.set(conversationGroupKey(item), conversationPlace(item, projectName) ?? CHATS_TAB_COPY.noProject);
  }
  return [...labels].map(([id, label]) => ({ id, label }));
}
