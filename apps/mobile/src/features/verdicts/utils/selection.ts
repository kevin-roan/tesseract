import { LIMITS } from "@tesseract/protocol";

export type ChatSelection = { active: boolean; runIds: readonly string[] };

export const EMPTY_SELECTION: ChatSelection = { active: false, runIds: [] };

export const canSelect = <T extends { runId: string | null }>(item: T): item is T & { runId: string } => item.runId !== null;

export function startSelection(selection: ChatSelection, runId?: string | null): ChatSelection {
  const runIds = runId && !selection.runIds.includes(runId) ? [...selection.runIds, runId] : selection.runIds;
  return { active: true, runIds };
}

export function toggleRunId(runIds: readonly string[], runId: string): readonly string[] {
  if (runIds.includes(runId)) return runIds.filter((id) => id !== runId);
  return runIds.length >= LIMITS.maxVerdictChats ? runIds : [...runIds, runId];
}

export const toggleSelection = (selection: ChatSelection, runId: string): ChatSelection => ({
  ...selection,
  runIds: toggleRunId(selection.runIds, runId),
});

export const isSelected = (selection: ChatSelection, runId: string | null): boolean =>
  runId !== null && selection.runIds.includes(runId);

/** Drops chats that left the list, e.g. deleted ones. */
export function pruneSelection(selection: ChatSelection, available: readonly (string | null)[]): ChatSelection {
  const known = new Set(available);
  const runIds = selection.runIds.filter((id) => known.has(id));
  return runIds.length === selection.runIds.length ? selection : { ...selection, runIds };
}
