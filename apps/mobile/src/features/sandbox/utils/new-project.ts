import {
  GIT_REF_PATTERN,
  GIT_URL_PATTERN,
  LIMITS,
  projectIdFromName,
  type CreateProject,
} from "@tesseract/protocol";

import type { Tone } from "@/lib/tone";

import type { ProjectDraft, ProjectDraftErrors } from "../types";
import type { PillTab } from "@/components/ui/pill-tabs";

import { MAX_GIT_URL_LENGTH, PROJECTS_ROOT } from "./constants";

export type NewProjectMode = "folder" | "clone" | "create";

export const NEW_PROJECT_COPY = {
  title: "New project",
  modes: { folder: "Open folder", clone: "Clone", create: "Create" } satisfies Record<NewProjectMode, string>,
  name: "Name",
  nameOptional: "Name (optional)",
  namePlaceholder: "my-app",
  gitUrl: "Git URL",
  gitUrlPlaceholder: "https://github.com/you/repo.git",
  branch: "Branch (optional)",
  branchHint: "Defaults to the repository's default branch.",
  branchPlaceholder: "main",
  cloneFailed: "Clone failed",
  openProject: "Open project",
  startOver: "Try again",
  waiting: "Waiting for git…",
} as const;

const MODES = ["folder", "clone", "create"] as const;

export const newProjectModes = (onHost: boolean): PillTab<NewProjectMode>[] =>
  MODES.filter((mode) => mode !== "folder" || onHost).map((value) => ({ value, label: NEW_PROJECT_COPY.modes[value] }));

/** `my-app` for `git@host:me/my-app.git`. */
export const nameFromGitUrl = (url: string): string =>
  url.trim().replace(/[/]+$/, "").replace(/\.git$/, "").split(/[/:]/).at(-1) ?? "";

/** The draft a mode submits: creating ignores the git fields, cloning may take its name from the URL. */
export function draftForMode(draft: ProjectDraft, mode: NewProjectMode): ProjectDraft {
  if (mode === "create") return { ...draft, gitUrl: "", branch: "" };
  return draft.name.trim() ? draft : { ...draft, name: nameFromGitUrl(draft.gitUrl) };
}

export const EMPTY_PROJECT_DRAFT: ProjectDraft = { name: "", gitUrl: "", branch: "" };

export const missingGitUrl = "Enter the repository's git URL.";

export type ProjectDraftValidation =
  | { ok: true; projectId: string; value: CreateProject }
  | { ok: false; errors: ProjectDraftErrors };

function nameError(name: string, projectId: string | null, existingIds: readonly string[]): string | undefined {
  if (!name) return "Enter a project name.";
  if (name.length > LIMITS.maxNameLength) return `Keep the name under ${LIMITS.maxNameLength} characters.`;
  if (!projectId) return "Use at least one letter or digit.";
  if (existingIds.includes(projectId)) return `A project named ${projectId} already exists.`;
  return undefined;
}

function gitUrlError(gitUrl: string): string | undefined {
  if (!gitUrl) return undefined;
  if (gitUrl.length > MAX_GIT_URL_LENGTH || !GIT_URL_PATTERN.test(gitUrl)) {
    return "Use an https://, ssh://, git:// or user@host:path URL.";
  }
  return undefined;
}

function branchError(branch: string, gitUrl: string): string | undefined {
  if (!branch) return undefined;
  if (!gitUrl) return "A branch only applies when cloning. Add a git URL or clear it.";
  if (!GIT_REF_PATTERN.test(branch)) return "That is not a valid branch name.";
  return undefined;
}

export function validateProjectDraft(draft: ProjectDraft, existingIds: readonly string[] = []): ProjectDraftValidation {
  const name = draft.name.trim();
  const gitUrl = draft.gitUrl.trim();
  const branch = draft.branch.trim();
  const projectId = projectIdFromName(name);
  const candidates: ProjectDraftErrors = {
    name: nameError(name, projectId, existingIds),
    gitUrl: gitUrlError(gitUrl),
    branch: branchError(branch, gitUrl),
  };
  const errors = Object.fromEntries(Object.entries(candidates).filter(([, message]) => message)) as ProjectDraftErrors;

  if (!projectId || Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    projectId,
    value: { name, ...(gitUrl ? { gitUrl } : {}), ...(gitUrl && branch ? { branch } : {}) },
  };
}

export function projectLocationHint(name: string, onHost = false): string {
  const projectId = projectIdFromName(name);
  if (onHost) return projectId ? `Created as ${projectId} in your projects folder` : "Becomes a folder in your projects folder.";
  return projectId ? `Created as ${PROJECTS_ROOT}/${projectId}` : `Becomes a folder in ${PROJECTS_ROOT}.`;
}

export const createProjectLabel = (draft: ProjectDraft): string =>
  draft.gitUrl.trim() ? "Clone project" : "Create project";

export function cloneBadge(exitCode: number | null | undefined): { label: string; tone: Tone } {
  if (exitCode === undefined) return { label: "Cloning", tone: "info" };
  return exitCode === 0 ? { label: "Cloned", tone: "success" } : { label: "Failed", tone: "danger" };
}

export function cloneFailureMessage(exitCode: number | null, removed = false): string {
  const reason = exitCode === null ? "git stopped before it finished." : `git exited with code ${exitCode}.`;
  if (removed) return `${reason} Nothing was left behind.`;
  return `${reason} The project folder stays in place, so you can open it and retry from a shell.`;
}
