import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { describeError } from "../../../app/connection";
import { DATA_KEYS, useApiClient, useApiQuery } from "../../../app/data";
import type { ChoiceOption } from "../../../components/ChoiceDropdown";
import { showToast } from "../../../components/Toast";
import { ACCOUNT_PICKER_LABELS as L } from "../../../features/agents/labels";
import { accountPickerOptions } from "../../../features/agents/model";
import { ACCOUNT_PICKER_KEYS, ACCOUNT_PICKER_REFRESH_MS } from "./constants";

export interface AccountPicker {
  /** Null while loading, or when the machine has a single account (nothing to switch). */
  options: ChoiceOption[] | null;
  value: string;
  busy: boolean;
  change(accountId: string): void;
}

/**
 * The composer's Claude account: in a project it pins the project's account (an open chat asks whether to copy itself over),
 * without one it changes the default. The list is fetched again every 30 s, so new `claude-<name>` logins appear.
 */
export function useAccountPicker(projectId: string | null): AccountPicker {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const accounts = useApiQuery(ACCOUNT_PICKER_KEYS.accounts, (api, signal) => api.claudeAccounts({ signal }), {
    refetchInterval: ACCOUNT_PICKER_REFRESH_MS,
  });
  const project = useApiQuery([...ACCOUNT_PICKER_KEYS.project, projectId], (api, signal) => api.getProject(projectId!, { signal }), {
    enabled: projectId !== null,
  });
  const list = accounts.data;
  const options = useMemo(() => (list && list.accounts.length > 1 ? accountPickerOptions(list) : null), [list]);
  const value = (projectId ? project.data?.claudeAccountId : null) ?? list?.defaultAccountId ?? "";

  const change = useCallback(
    async (accountId: string) => {
      if (!client || !list || accountId === value) return;
      setBusy(true);
      try {
        if (projectId) {
          const updated = await client.setProjectClaudeAccount(projectId, { accountId });
          queryClient.setQueryData(DATA_KEYS.api(client.baseUrl, ...ACCOUNT_PICKER_KEYS.project, projectId), updated);
          showToast(L.projectChanged(updated.name || updated.id, accountId));
        } else {
          queryClient.setQueryData(DATA_KEYS.api(client.baseUrl, ...ACCOUNT_PICKER_KEYS.accounts), await client.setDefaultClaudeAccount({ accountId }));
          showToast(L.defaultChanged(accountId));
        }
        void queryClient.invalidateQueries({ queryKey: DATA_KEYS.api(client.baseUrl, ...ACCOUNT_PICKER_KEYS.accounts) });
      } catch (failure) {
        showToast(L.failed(describeError(failure)));
      } finally {
        setBusy(false);
      }
    },
    [client, list, value, projectId, queryClient],
  );

  return { options, value, busy, change: (accountId) => void change(accountId) };
}
