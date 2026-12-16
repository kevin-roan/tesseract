import type { Artifact, ArtifactSource } from "@tesseract/protocol";

import type { ChoiceOption } from "@/features/sandbox/components/choice-tabs";
import type { PillTab } from "@/components/ui/pill-tabs";
import { newestFirst } from "@/features/sandbox/utils/collections";

import { ALL_PROJECTS } from "./constants";

export type SourceFilter = "all" | ArtifactSource;

export type FilesView = "shared" | "builds";

export const FILES_VIEWS: readonly PillTab<FilesView>[] = [
  { value: "shared", label: "Shared files" },
  { value: "builds", label: "Project builds" },
];

export type FileFilters = { projectId: string | null; source: SourceFilter };

export const DEFAULT_FILE_FILTERS: FileFilters = { projectId: null, source: "all" };

export const SOURCE_FILTERS: readonly { id: SourceFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "agent", label: "Shared by the agent" },
  { id: "build", label: "Builds" },
];

export const isSourceFilter = (value: string): value is SourceFilter =>
  SOURCE_FILTERS.some((option) => option.id === value);

export function filterFiles(artifacts: readonly Artifact[], { projectId, source }: FileFilters): Artifact[] {
  return newestFirst(
    artifacts.filter(
      (artifact) => (!projectId || artifact.projectId === projectId) && (source === "all" || artifact.source === source),
    ),
    (artifact) => artifact.createdAt,
  );
}

export function projectFilterOptions(
  files: readonly { projectId: string }[],
  names: ReadonlyMap<string, string>,
): ChoiceOption[] {
  const ids = [...new Set(files.map((file) => file.projectId))];
  if (ids.length < 2) return [];
  const options = ids
    .map((id) => ({ id, label: names.get(id) ?? id }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [{ id: ALL_PROJECTS, label: "All projects" }, ...options];
}

export const projectFilterId = (value: string): string | null => (value === ALL_PROJECTS ? null : value);
