import type { AgentKind } from "@tesseract/protocol";
import { useMemo } from "react";
import { useConnection } from "../../app/connection";
import { useSettings } from "../../app/settings";
import { useAgentProviders } from "../../features/agents/hooks/use-agent-providers";
import { useAgentDetails } from "../../features/agents/hooks/use-agent-details";
import { useAgentProjects, useAgentRuns } from "../../features/agents/hooks/use-agent-runs";
import { useNow } from "../../features/agents/hooks/use-now";
import { addedProviderName } from "../../features/agents/providers";
import { quickRuns } from "../../features/agents/quick-runs";
import { useQuickRunsStore } from "../../features/agents/quick-runs-store";
import { useSeenRuns, useSeenRunsSync } from "../../features/agents/seen-store";
import { activeMachine, machineLabel } from "../../features/machines";
import { chatRow, chatsContext } from "../../features/overview/chats-model";
import type { ChatRowItem } from "../../features/overview/chats-types";
import { ipc } from "../../lib/ipc";

export interface QuickRunItem {
  key: string;
  chat: ChatRowItem;
  agent: AgentKind;
  /** Named only when the user added it. */
  provider: string | null;
}

export function useQuickRuns() {
  useSeenRunsSync();
  const ids = useQuickRunsStore((state) => state.ids);
  const settle = useQuickRunsStore((state) => state.settle);
  const since = useSeenRuns((state) => state.since);
  const seenIds = useSeenRuns((state) => state.ids);
  const { runs } = useAgentRuns();
  const { projects } = useAgentProjects();
  const { attention } = useAgentDetails();
  const { claudeChatTitles } = useSettings();
  const { machines, config } = useConnection();
  const { settings } = useAgentProviders();
  const now = useNow();
  const active = activeMachine(machines);

  const items = useMemo<QuickRunItem[]>(() => {
    const context = chatsContext({ runs, archived: null, projects, attention, seen: { since, ids: seenIds }, claudeTitles: claudeChatTitles, now });
    return quickRuns(ids, runs ?? []).map(({ id, latest }) => ({ key: id, chat: chatRow(latest, context), agent: latest.agent, provider: addedProviderName(settings, latest) }));
  }, [ids, runs, projects, attention, since, seenIds, claudeChatTitles, now, settings]);

  return {
    items,
    machine: active ? machineLabel(active) : (config?.name ?? null),
    open: (runId: string) => void ipc.window.openInMain(runId).catch(() => undefined),
    settle,
  };
}
