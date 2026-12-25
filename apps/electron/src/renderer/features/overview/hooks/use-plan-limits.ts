import { useMemo } from "react";
import { describeError } from "../../../app/connection";
import { useApiQuery } from "../../../app/data";
import { ACCOUNT_PICKER_KEYS } from "../../../pages/agents/shared/constants";
import { PLAN_LIMITS_KEY, PLAN_LIMITS_REFRESH_MS } from "../constants";
import { PLAN_LIMIT_LABELS } from "../labels";
import { accountUsage, planLimits, type AccountUsage } from "../plan-limits";

function useLimitsQuery() {
  return useApiQuery(PLAN_LIMITS_KEY, (api, signal) => api.claudeLimits({ signal }), { refetchInterval: PLAN_LIMITS_REFRESH_MS });
}

export function useAccountUsage(accountId: string): AccountUsage {
  const { data, dataUpdatedAt, error } = useLimitsQuery();
  return useMemo(() => {
    if (data) return accountUsage(data, accountId, dataUpdatedAt / 1000);
    return { items: [], message: error ? describeError(error) : PLAN_LIMIT_LABELS.loading };
  }, [data, dataUpdatedAt, error, accountId]);
}

export function usePlanLimits() {
  const limits = useLimitsQuery();
  const accounts = useApiQuery(ACCOUNT_PICKER_KEYS.accounts, (api, signal) => api.claudeAccounts({ signal }));
  const { data, dataUpdatedAt, refetch } = limits;
  return {
    accounts: useMemo(() => (data ? planLimits(data, accounts.data, dataUpdatedAt / 1000) : []), [data, accounts.data, dataUpdatedAt]),
    refetch,
  };
}
