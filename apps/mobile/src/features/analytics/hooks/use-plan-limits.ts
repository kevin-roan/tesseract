import { useMemo } from "react";

import { useClaudeAccounts } from "@/features/claude-account/hooks/use-claude-accounts";

import { accountLimitsView, type AccountLimitsView } from "../utils/limits";
import { useClaudeLimits } from "./use-analytics-queries";

/** Plan limits per Claude account; accounts without a subscription login and without an error are left out. */
export function usePlanLimits(): AccountLimitsView[] {
  const limits = useClaudeLimits().data;
  const accounts = useClaudeAccounts().data;
  return useMemo(() => {
    if (!limits) return [];
    const now = Date.now();
    return limits.accounts
      .map((entry) => {
        const profile = accounts?.accounts.find((account) => account.id === entry.accountId);
        const name = profile?.account?.email ?? profile?.account?.displayName ?? entry.accountId;
        return accountLimitsView(entry, name, now);
      })
      .filter((view) => view.rows.length > 0);
  }, [limits, accounts]);
}
