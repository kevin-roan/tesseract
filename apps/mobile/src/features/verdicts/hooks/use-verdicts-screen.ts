import { useCallback, useMemo, useState } from "react";
import { PlusIcon } from "phosphor-react-native";
import type { Verdict } from "@tesseract/protocol";

import type { HeaderAction } from "@/components/ui/header";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { describeError } from "@/features/sandbox/utils/errors";

import { VERDICT_COPY } from "../utils/content";
import { useVerdictNavigation } from "./use-verdict-navigation";
import { useVerdictLists } from "./use-verdict-queries";

export type VerdictFilter = "active" | "all";

/** Every verdict on the computer, active first. */
export function useVerdictsScreen() {
  const nav = useVerdictNavigation();
  const { query, all, active } = useVerdictLists();
  const { refreshing, refresh } = useSandboxRefresh();
  const [filter, setFilter] = useState<VerdictFilter>("active");
  const shown: VerdictFilter = active.length === 0 && all.length > 0 ? "all" : filter;

  const filters = useMemo(
    () => [
      { value: "active" as VerdictFilter, label: VERDICT_COPY.active, count: active.length },
      { value: "all" as VerdictFilter, label: VERDICT_COPY.all, count: all.length },
    ],
    [active.length, all.length],
  );

  const create = useCallback(() => nav.create(), [nav]);
  const headerActions = useMemo<HeaderAction[]>(
    () => [{ id: "create", icon: PlusIcon, label: VERDICT_COPY.create, onPress: create }],
    [create],
  );

  return {
    items: shown === "active" ? active : all,
    filter: shown,
    filters,
    setFilter,
    empty: !query.isLoading && !query.error && all.length === 0,
    hasVerdicts: all.length > 0,
    loading: query.isLoading,
    error: query.error ? describeError(query.error) : null,
    retry: () => void query.refetch(),
    open: (verdict: Verdict) => nav.open(verdict.id),
    create,
    headerActions,
    back: nav.back,
    refreshing,
    refresh,
  };
}
