import { useCallback, useMemo } from "react";

import { useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { describeError } from "@/features/sandbox/utils/errors";

import {
  CLAUDE_ACCOUNTS_COPY,
  composerAccountId,
  composerAccountLabel,
  composerAccountOptions,
  findClaudeAccount,
  isClaudeAccountsUnsupported,
} from "../utils/accounts";
import { useClaudeAccounts, useSetDefaultClaudeAccount, useSetProjectClaudeAccount } from "./use-claude-accounts";

/**
 * The Claude account picker of a chat composer: in a project it pins the project's account, without one it changes the machine's default. Hidden until the machine has more than one account.
 */
export function useComposerClaudeAccount(projectId: string | null) {
  const accounts = useClaudeAccounts();
  const projects = useProjects();
  const setProject = useSetProjectClaudeAccount();
  const setDefault = useSetDefaultClaudeAccount();
  const list = accounts.data;
  const project = projectId ? projects.data?.find((item) => item.id === projectId) : undefined;

  const pendingProject = setProject.isPending && setProject.variables?.projectId === projectId ? setProject.variables.accountId : undefined;
  const pendingDefault = setDefault.isPending ? setDefault.variables?.accountId : undefined;
  const projectAccountId = pendingProject !== undefined ? pendingProject : (project?.claudeAccountId ?? null);

  const id = list ? (projectId ? composerAccountId(list, projectAccountId) : (pendingDefault ?? list.defaultAccountId)) : null;
  const options = useMemo(() => (list ? composerAccountOptions(list) : []), [list]);

  const { refetch } = accounts;
  /** Opening the picker looks for accounts logged in since the list was loaded. */
  const refresh = useCallback(() => void refetch(), [refetch]);

  const { mutate: mutateProject, reset: resetProject } = setProject;
  const { mutate: mutateDefault, reset: resetDefault } = setDefault;
  const select = useCallback(
    (next: string) => {
      if (!list || next === id || !findClaudeAccount(list, next)?.present) return;
      resetProject();
      resetDefault();
      if (projectId) mutateProject({ projectId, accountId: next });
      else mutateDefault({ accountId: next });
    },
    [list, id, projectId, mutateProject, mutateDefault, resetProject, resetDefault],
  );

  const visible = list !== undefined && list.accounts.length > 1 && !isClaudeAccountsUnsupported(accounts.error);
  const failure = setProject.error ?? setDefault.error;

  return {
    visible,
    id,
    list,
    /** False until the project's own pick is known, while `id` may still be only the default. */
    resolved: list !== undefined && (projectId === null || projects.data !== undefined),
    label: id ? composerAccountLabel(id) : "",
    saving: setProject.isPending || setDefault.isPending,
    options,
    sheet: {
      title: CLAUDE_ACCOUNTS_COPY.composerSheet,
      footnote: projectId ? CLAUDE_ACCOUNTS_COPY.composerProjectFootnote : CLAUDE_ACCOUNTS_COPY.composerDefaultFootnote,
    },
    refresh,
    select,
    error: failure ? describeError(failure) : null,
    dismissError: () => {
      resetProject();
      resetDefault();
    },
  };
}

export type ComposerClaudeAccountState = ReturnType<typeof useComposerClaudeAccount>;
