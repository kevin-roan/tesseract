import { useProject, useProjectGitDiff } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { describeError } from "@/features/sandbox/utils/errors";

import { DIFF_COPY } from "../utils/content";
import { usePatchRows } from "./use-patch-rows";

/** The uncommitted changes of a project as collapsible per-file rows. */
export function useDiffScreen(projectId: string) {
  const nav = useSandboxNavigation();
  const project = useProject(projectId);
  const diff = useProjectGitDiff(projectId);
  const { fileCount, rows, summary, toggle } = usePatchRows(diff.data?.patch);
  const { refetch } = diff;

  return {
    title: project.data?.name ?? DIFF_COPY.title,
    subtitle: summary,
    rows,
    empty: Boolean(diff.data) && fileCount === 0,
    truncated: diff.data?.truncated ?? false,
    loading: diff.isLoading,
    refreshing: diff.isRefetching,
    error: diff.error && !diff.data ? describeError(diff.error) : null,
    refresh: () => void refetch(),
    toggle,
    back: nav.back,
  };
}
