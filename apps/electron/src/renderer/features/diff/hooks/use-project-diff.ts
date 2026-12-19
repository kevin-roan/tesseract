import { useMemo, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiQuery } from "../../../app/data";
import { DIFF_REFRESH_MS } from "../constants";
import { parsePatch } from "../parse-patch";
import { splitRows } from "../split";

/** `runId`: only what that chat changed; otherwise every uncommitted change of the project. */
export function useProjectDiff(projectId: string, runId?: string) {
  const query = useApiQuery(
    runId ? ["agent-runs", runId, "changes"] : ["projects", projectId, "git-diff"],
    (client, signal) => (runId ? client.getAgentRunChanges(runId, { signal }) : client.getProjectGitDiff(projectId, { signal })),
    {
      refetchInterval: DIFF_REFRESH_MS,
      refetchOnMount: "always",
    },
  );
  const files = useMemo(() => (query.data ? parsePatch(query.data.patch) : null), [query.data]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const file = files?.find((candidate) => candidate.path === selectedPath) ?? files?.[0] ?? null;
  const rows = useMemo(() => (file ? splitRows(file) : []), [file]);
  const totals = useMemo(
    () => (files ?? []).reduce((sum, entry) => ({ added: sum.added + entry.added, removed: sum.removed + entry.removed }), { added: 0, removed: 0 }),
    [files],
  );

  return {
    files,
    file,
    rows,
    totals,
    truncated: query.data?.truncated ?? false,
    loading: query.isPending,
    refreshing: query.isFetching,
    error: query.error && !query.data ? describeError(query.error) : null,
    select: setSelectedPath,
    refresh: () => void query.refetch(),
  };
}

export type ProjectDiff = ReturnType<typeof useProjectDiff>;
