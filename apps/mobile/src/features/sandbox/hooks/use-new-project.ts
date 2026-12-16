import { useCallback, useEffect, useMemo, useState } from "react";
import { isFinalProcessState } from "@tesseract/protocol";

import type { CloneJob, ProjectDraft, ProjectDraftErrors, ProjectField } from "../types";
import { describeError } from "../utils/errors";
import {
  EMPTY_PROJECT_DRAFT,
  cloneBadge,
  cloneFailureMessage,
  draftForMode,
  missingGitUrl,
  NEW_PROJECT_COPY,
  newProjectModes,
  type NewProjectMode,
  createProjectLabel,
  projectLocationHint,
  validateProjectDraft,
} from "../utils/new-project";
import { useLogStream } from "./use-log-stream";
import { useCreateProject } from "./use-sandbox-mutations";
import { useSandboxNavigation } from "./use-sandbox-navigation";
import { useProcesses, useProjects } from "./use-sandbox-queries";
import { useSandboxRuntime } from "./use-sandbox-runtime";

type FormState = { draft: ProjectDraft; errors: ProjectDraftErrors };

/**
 * Creates a project; when the controller clones it, follows the clone's log
 * until git exits and then opens the project. The exit comes from the log
 * stream, or from the process list the events socket keeps current.
 */
export function useNewProject() {
  const nav = useSandboxNavigation();
  const projects = useProjects();
  const processes = useProcesses();
  const create = useCreateProject();
  const { onHost } = useSandboxRuntime();
  const [chosenMode, setChosenMode] = useState<NewProjectMode | null>(null);
  const modes = useMemo(() => newProjectModes(onHost), [onHost]);
  const mode = chosenMode ?? (onHost ? "folder" : "create");
  const [form, setForm] = useState<FormState>({ draft: EMPTY_PROJECT_DRAFT, errors: {} });
  const [job, setJob] = useState<CloneJob | null>(null);
  const logs = useLogStream(job ? { kind: "process", id: job.processId } : null);
  const { mutate, reset, isPending, isError } = create;
  const { replaceWithProject } = nav;

  const existingIds = useMemo(() => (projects.data ?? []).map((project) => project.id), [projects.data]);

  const setField = useCallback(
    (field: ProjectField, value: string) => {
      if (isError) reset();
      setForm((current) => ({
        draft: { ...current.draft, [field]: value },
        errors: { ...current.errors, [field]: undefined },
      }));
    },
    [isError, reset],
  );

  const submit = useCallback(() => {
    if (isPending) return;
    if (mode === "clone" && !form.draft.gitUrl.trim()) {
      setForm((current) => ({ ...current, errors: { ...current.errors, gitUrl: missingGitUrl } }));
      return;
    }
    const validation = validateProjectDraft(draftForMode(form.draft, mode), existingIds);
    if (!validation.ok) {
      setForm((current) => ({ ...current, errors: validation.errors }));
      return;
    }
    reset();
    mutate(validation.value, {
      onSuccess: ({ project, processId }) => {
        if (processId) setJob({ projectId: project.id, processId, gitUrl: validation.value.gitUrl ?? "" });
        else replaceWithProject(project.id);
      },
    });
  }, [isPending, mode, form.draft, existingIds, reset, mutate, replaceWithProject]);

  const process = job ? processes.data?.find((entry) => entry.id === job.processId) : undefined;
  const processExit = process && isFinalProcessState(process.state) ? process.exitCode : undefined;
  const exitCode = logs.exitCode !== undefined ? logs.exitCode : processExit;

  useEffect(() => {
    if (job && exitCode === 0) replaceWithProject(job.projectId);
  }, [job, exitCode, replaceWithProject]);

  const selectMode = useCallback(
    (next: NewProjectMode) => {
      reset();
      setForm((current) => ({ ...current, errors: {} }));
      setChosenMode(next);
    },
    [reset],
  );

  const startOver = useCallback(() => {
    reset();
    setJob(null);
  }, [reset]);

  /** A failed clone that left nothing behind takes its project with it. */
  const removed = job !== null && onHost && projects.data !== undefined && !existingIds.includes(job.projectId);

  const openProject = useCallback(() => {
    if (job) replaceWithProject(job.projectId);
  }, [job, replaceWithProject]);

  return {
    nav,
    onHost,
    mode,
    modes,
    selectMode,
    form: {
      draft: form.draft,
      errors: form.errors,
      setField,
      submit,
      submitting: isPending,
      submitLabel: createProjectLabel(draftForMode(form.draft, mode)),
      locationHint: projectLocationHint(draftForMode(form.draft, mode).name, onHost),
      error: create.error ? describeError(create.error) : null,
    },
    clone: job
      ? {
          ...job,
          lines: logs.lines,
          exitCode,
          badge: cloneBadge(exitCode),
          failure: exitCode !== undefined && exitCode !== 0 ? cloneFailureMessage(exitCode, removed) : null,
          emptyLabel: logs.error ?? NEW_PROJECT_COPY.waiting,
          removed,
          openProject,
          startOver,
        }
      : null,
  };
}

export type NewProjectState = ReturnType<typeof useNewProject>;
