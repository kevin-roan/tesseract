import { useCallback, useMemo, useState } from "react";

import { useProjectOptions } from "@/features/chat/hooks/use-project-options";
import { useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { confirm } from "@/lib/confirm";

import { BRAIN_COPY, BRAIN_EDITOR_COPY } from "../utils/content";
import { confidentialProjectIds } from "../utils/contexts";
import { changesToSave, conflictingFields, draftFields, dropEdits, editField, isComplete, isDirty, type BrainEdits, type BrainFields } from "../utils/draft";

const GENERAL_ID = "";

const askToDiscard = () =>
  confirm({
    title: BRAIN_EDITOR_COPY.discardTitle,
    message: BRAIN_EDITOR_COPY.discardMessage,
    confirmLabel: BRAIN_EDITOR_COPY.discard,
    cancelLabel: BRAIN_EDITOR_COPY.keep,
    destructive: true,
  });

/** The draft of a context over `saved`, its newest saved version, which may change while the user types. */
export function useBrainEditor(saved: BrainFields) {
  const [edits, setEdits] = useState<BrainEdits>({});
  const projects = useProjects();
  const projectOptions = useProjectOptions();
  const fields = useMemo(() => draftFields(edits, saved), [edits, saved]);
  const dirty = isDirty(edits, saved);
  const conflicts = useMemo(() => conflictingFields(edits, saved), [edits, saved]);
  const { release } = useLeaveGuard(dirty, askToDiscard);

  const setTitle = useCallback((title: string) => setEdits((current) => editField(current, saved, "title", title)), [saved]);
  const setContent = useCallback((content: string) => setEdits((current) => editField(current, saved, "content", content)), [saved]);
  const setProject = useCallback((id: string) => setEdits((current) => editField(current, saved, "projectId", id === GENERAL_ID ? null : id)), [saved]);
  const reset = useCallback(() => setEdits({}), []);
  const takeSaved = useCallback(() => setEdits((current) => dropEdits(current, conflicts)), [conflicts]);
  const discard = useCallback(async () => {
    if (dirty && !(await askToDiscard())) return false;
    setEdits({});
    return true;
  }, [dirty]);

  const options = useMemo(() => [{ id: GENERAL_ID, label: BRAIN_COPY.general }, ...projectOptions], [projectOptions]);
  const locked = saved.projectId !== null && confidentialProjectIds(projects.data).has(saved.projectId);

  return {
    fields,
    dirty,
    complete: isComplete(fields),
    conflicted: conflicts.length > 0,
    takeSaved,
    changes: () => changesToSave(edits, saved),
    setTitle,
    setContent,
    project: { id: fields.projectId ?? GENERAL_ID, options, select: setProject, locked },
    reset,
    discard,
    /** Lets the screen leave while the draft that was just saved still counts as unsaved. */
    release,
  };
}

export type BrainEditorState = ReturnType<typeof useBrainEditor>;
