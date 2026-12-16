import { useMemo } from "react";

import { USAGE_RANGES, activeProjectIds, latestDay, runningAgentCount } from "@/features/home/utils/usage";
import { useAgentRuns, useProcesses, useProjects, useTerminals } from "@/features/sandbox/hooks/use-sandbox-queries";

import { todayKpis } from "../utils/overview";
import { useUsageReport } from "./use-analytics-queries";

export function useAnalyticsOverview() {
  const report = useUsageReport(USAGE_RANGES[0]).data;
  const projects = useProjects().data;
  const processes = useProcesses().data;
  const runs = useAgentRuns().data;
  const terminals = useTerminals().data;

  return useMemo(() => {
    const today = latestDay(report);
    return todayKpis({
      activeProjects: activeProjectIds(processes ?? [], runs ?? [], terminals ?? []).size,
      totalProjects: projects?.length ?? 0,
      runningAgents: runningAgentCount(runs ?? []),
      sessionsToday: today.sessions,
      tokensToday: today.tokens,
      messagesToday: today.messages,
    });
  }, [report, processes, runs, terminals, projects]);
}
