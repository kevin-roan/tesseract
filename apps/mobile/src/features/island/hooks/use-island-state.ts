import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AgentRunDetail } from "@tesseract/protocol";

import { lastText } from "@/features/chat/utils/messages";
import { useUsage } from "@/features/home/hooks/use-usage";
import { sandboxKeys } from "@/features/sandbox/api/query-keys";
import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";
import { useAgentRuns, useBuilds, useProcesses, useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";

import type { IslandState } from "@/modules/tesseract-island";

import { USAGE_DAYS } from "../utils/constants";
import { islandState } from "../utils/state";

export function useIslandState(): IslandState {
  const sandbox = useActiveSandbox();
  const queryClient = useQueryClient();
  const runs = useAgentRuns();
  const processes = useProcesses();
  const builds = useBuilds();
  const projects = useProjects();
  const usage = useUsage(USAGE_DAYS);

  return useMemo(
    () => {
      const running = sandbox ? (runs.data ?? []).filter((run) => run.state === "running") : [];
      const replies = Object.fromEntries(
        running.map(({ id }) => [id, lastText(queryClient.getQueryData<AgentRunDetail>(sandboxKeys.agentRun(sandbox?.id ?? "", id))?.events ?? [])]),
      );
      return islandState({
        sandbox: sandbox ? { id: sandbox.id, name: sandbox.name } : null,
        runs: runs.data,
        replies,
        processes: processes.data,
        builds: builds.data,
        projects: projects.data,
        usage: usage.data,
      });
    },
    [queryClient, sandbox, runs.data, processes.data, builds.data, projects.data, usage.data],
  );
}
