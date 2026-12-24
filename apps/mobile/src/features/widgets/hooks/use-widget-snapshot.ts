import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AgentRunDetail } from "@tesseract/protocol";
import { useShallow } from "zustand/react/shallow";

import type { WidgetSnapshot } from "@/modules/tesseract-island";

import { analyticsKeys } from "@/features/analytics/api/query-keys";
import { useSessions } from "@/features/chats/hooks/use-sessions";
import { CHAT_LIST_LIMIT } from "@/features/chats/utils/constants";
import { useUsage } from "@/features/home/hooks/use-usage";
import { useInbox } from "@/features/inbox/hooks/use-inbox";
import { sandboxKeys } from "@/features/sandbox/api/query-keys";
import { useActiveSandbox } from "@/features/sandbox/hooks/use-sandbox-client";
import { useAgentRuns, useBuilds, useProcesses, useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxQuery } from "@/features/sandbox/hooks/use-sandbox-query";
import { useResourceHistoryStore } from "@/features/sandbox/store/resource-history-store";
import { useSettingsStore } from "@/features/settings/store/settings-store";

import { WIDGET_LIMITS_REFRESH_MS, WIDGET_USAGE_DAYS } from "../utils/constants";
import { widgetPalettes } from "../utils/palette";
import { widgetSnapshot } from "../utils/snapshot";

/** What the widgets show for the active computer; null until its lists have loaded, so they keep the last picture. */
export function useWidgetSnapshot(): WidgetSnapshot | null {
  const sandbox = useActiveSandbox();
  const queryClient = useQueryClient();
  const runs = useAgentRuns();
  const processes = useProcesses();
  const builds = useBuilds();
  const projects = useProjects();
  const sessions = useSessions({ limit: CHAT_LIST_LIMIT });
  const inbox = useInbox();
  const usage = useUsage(WIDGET_USAGE_DAYS);
  const limits = useSandboxQuery(analyticsKeys.limits, (client, signal) => client.claudeLimits({ signal }), {
    refetchInterval: WIDGET_LIMITS_REFRESH_MS,
  });
  const samples = useResourceHistoryStore((state) => (sandbox ? state.samples[sandbox.id] : undefined));
  const appearance = useSettingsStore(
    useShallow((state) => ({ appearance: state.appearance, darkTheme: state.darkTheme, lightTheme: state.lightTheme })),
  );

  const palettes = useMemo(() => widgetPalettes(appearance), [appearance]);
  const loaded = runs.data !== undefined && ![processes, builds, projects, sessions, usage, limits].some((query) => query.isPending);

  return useMemo(() => {
    if (!sandbox || !loaded) return null;
    const events = Object.fromEntries(
      (runs.data ?? [])
        .filter((run) => run.state === "running")
        .map(({ id }) => [id, queryClient.getQueryData<AgentRunDetail>(sandboxKeys.agentRun(sandbox.id, id))?.events ?? []]),
    );
    return widgetSnapshot({
      machine: sandbox.name,
      palettes,
      runs: runs.data,
      events,
      processes: processes.data,
      builds: builds.data,
      projects: projects.data,
      sessions: sessions.data,
      inbox: inbox.data?.items,
      usage: usage.data,
      limits: limits.data,
      samples,
    });
  }, [
    sandbox,
    loaded,
    queryClient,
    palettes,
    runs.data,
    processes.data,
    builds.data,
    projects.data,
    sessions.data,
    inbox.data,
    usage.data,
    limits.data,
    samples,
  ]);
}
