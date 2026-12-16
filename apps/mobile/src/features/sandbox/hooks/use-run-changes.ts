import { useMemo } from "react";
import type { GitFileStatus, SyncFileChange } from "@tesseract/protocol";

import { useInterval } from "@/hooks/use-interval";

import { GIT_CHANGES_REFRESH_INTERVAL_MS } from "../utils/constants";
import { describeError } from "../utils/errors";
import { useProjectGit } from "./use-sandbox-queries";

const changeKind = ({ index, worktree }: GitFileStatus): SyncFileChange["kind"] => {
  const code = `${index}${worktree}`;
  if (code.includes("D")) return "deleted";
  return code.includes("A") || code.includes("?") ? "added" : "modified";
};

/** On a host machine the project is the repository itself, so its changes are git's uncommitted files. */
export function useRunChanges(projectId: string | null, enabled: boolean, active: boolean) {
  const git = useProjectGit(projectId ?? "", enabled);
  const { refetch } = git;
  useInterval(() => void refetch(), enabled && projectId !== null && active ? GIT_CHANGES_REFRESH_INTERVAL_MS : null);

  const changes = useMemo<SyncFileChange[]>(
    () => (git.data?.files ?? []).map((file) => ({ path: file.path, kind: changeKind(file), sha256: null, size: null })),
    [git.data],
  );

  return { changes, error: git.error && !git.data ? describeError(git.error) : null, refetch };
}
