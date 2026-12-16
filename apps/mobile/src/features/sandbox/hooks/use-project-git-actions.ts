import { useCallback, useRef, useState } from "react";
import type { ProjectGitAction } from "@tesseract/protocol";

import { showToast } from "@/components/ui/toast";

import type { GitSheetsState } from "../components/git-sheets";
import { describeError } from "../utils/errors";
import { GIT_ACTION_OPTIONS, GIT_COPY, isGitAction } from "../utils/git-actions";
import { useRunProjectGit } from "./use-sandbox-mutations";

/** Pull, push and commit on the project itself. */
export function useProjectGitActions(projectId: string) {
  const git = useRunProjectGit();
  const { mutate, isPending } = git;
  const [menuVisible, setMenuVisible] = useState(false);
  const [commitVisible, setCommitVisible] = useState(false);
  const [message, setMessage] = useState("");
  const queued = useRef<ProjectGitAction | null>(null);

  const run = useCallback(
    (action: ProjectGitAction, text?: string) =>
      mutate(
        { projectId, action, ...(text ? { message: text } : {}) },
        {
          onSuccess: () => {
            if (action === "commit") {
              setMessage("");
              setCommitVisible(false);
            }
            showToast({ message: GIT_COPY.done[action], tone: "success" });
          },
        },
      ),
    [mutate, projectId],
  );

  const select = useCallback((id: string) => {
    queued.current = isGitAction(id) ? id : null;
    setMenuVisible(false);
  }, []);

  const onDismissed = useCallback(() => {
    const action = queued.current;
    queued.current = null;
    if (action === "commit") setCommitVisible(true);
    else if (action) run(action);
  }, [run]);

  const commit = useCallback(() => {
    if (message.trim() && !isPending) run("commit", message.trim());
  }, [message, isPending, run]);

  const sheets: GitSheetsState = {
    menuVisible,
    options: GIT_ACTION_OPTIONS,
    closeMenu: () => setMenuVisible(false),
    select,
    onDismissed,
    commitVisible,
    closeCommit: () => setCommitVisible(false),
    message,
    setMessage,
    commit,
    pending: isPending ? (git.variables?.action ?? null) : null,
  };

  return { sheets, openMenu: () => setMenuVisible(true), error: git.error ? describeError(git.error) : null };
}
