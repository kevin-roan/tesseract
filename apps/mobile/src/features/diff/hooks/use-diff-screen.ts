import { useCallback, useMemo, useState } from "react";

import { useProject, useProjectGitDiff } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { describeError } from "@/features/sandbox/utils/errors";

import { DIFF_COPY } from "../utils/content";
import { diffRows, parsePatch } from "../utils/parse-patch";

/** The uncommitted changes of a project as collapsible per-file rows. */
export function useDiffScreen(projectId: string) {
  const nav = useSandboxNavigation();
  const project = useProject(projectId);
  const diff = useProjectGitDiff(projectId);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const { refetch } = diff;

  const files = useMemo(() => parsePatch(diff.data?.patch ?? ""), [diff.data]);
  const rows = useMemo(() => diffRows(files, collapsed), [files, collapsed]);
  const added = useMemo(() => files.reduce((sum, file) => sum + file.added, 0), [files]);
  const removed = useMemo(() => files.reduce((sum, file) => sum + file.removed, 0), [files]);

  const toggle = useCallback((path: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(path)) next.add(path);
      return next;
    });
  }, []);

  return {
    title: project.data?.name ?? DIFF_COPY.title,
    subtitle: files.length > 0 ? DIFF_COPY.summary(files.length, added, removed) : undefined,
    rows,
    empty: Boolean(diff.data) && files.length === 0,
    truncated: diff.data?.truncated ?? false,
    loading: diff.isLoading,
    refreshing: diff.isRefetching,
    error: diff.error && !diff.data ? describeError(diff.error) : null,
    refresh: () => void refetch(),
    toggle,
    back: nav.back,
  };
}
