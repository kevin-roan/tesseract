import { LIMITS } from "@tesseract/protocol";

export type ChatSelection = { active: boolean; runIds: readonly string[] };

export const EMPTY_SELECTION: ChatSelection = { active: false, runIds: [] };

export const canSelect = (item: { runId: string | null }): item is { runId: string } => item.runId !== null;

export function startSelection(selection: ChatSelection, runId?: string | null): ChatSelection {
  const runIds = runId && !selection.runIds.includes(runId) ? [...selection.runIds, runId] : selection.runIds;
  return { active: true, runIds };
}

export function toggleSelection(selection: ChatSelection, runId: string): ChatSelection {
  if (selection.runIds.includes(runId)) return { ...selection, runIds: selection.runIds.filter((id) => id !== runId) };
  if (selection.runIds.length >= LIMITS.maxVerdictChats) return selection;
  return { ...selection, runIds: [...selection.runIds, runId] };
}

export const isSelected = (selection: ChatSelection, runId: string | null): boolean =>
  runId !== null && selection.runIds.includes(runId);

/** Drops chats that left the list, e.g. deleted ones. */
export function pruneSelection(selection: ChatSelection, available: readonly (string | null)[]): ChatSelection {
  const known = new Set(available);
  const runIds = selection.runIds.filter((id) => known.has(id));
  return runIds.length === selection.runIds.length ? selection : { ...selection, runIds };
}
