import { useMemo } from "react";
import { useApiQuery } from "../../../app/data";
import { ACCOUNT_PICKER_KEYS } from "../../../pages/agents/shared/constants";
import { PLAN_LIMITS_KEY, PLAN_LIMITS_REFRESH_MS } from "../constants";
import { planLimits } from "../plan-limits";

export function usePlanLimits() {
  const limits = useApiQuery(PLAN_LIMITS_KEY, (api, signal) => api.claudeLimits({ signal }), { refetchInterval: PLAN_LIMITS_REFRESH_MS });
  const accounts = useApiQuery(ACCOUNT_PICKER_KEYS.accounts, (api, signal) => api.claudeAccounts({ signal }));
  const { data, dataUpdatedAt, refetch } = limits;
  return {
    accounts: useMemo(() => (data ? planLimits(data, accounts.data, dataUpdatedAt / 1000) : []), [data, accounts.data, dataUpdatedAt]),
    refetch,
  };
}
