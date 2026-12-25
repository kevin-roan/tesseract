import { useCallback, useMemo } from "react";
import type { AgentRun } from "@tesseract/protocol";

import { AGENT_DETAILS } from "@/features/chat/utils/agents";
import { useForkOrigin } from "@/features/chats/hooks/use-fork-origin";
import { promptTitle } from "@/features/chats/utils/conversations";
import { useInbox } from "@/features/inbox/hooks/use-inbox";
import { needsAttention } from "@/features/inbox/utils/group";
import { useProjectFrameworks } from "@/features/sandbox/hooks/use-project-frameworks";
import { useProjectLabel } from "@/features/sandbox/hooks/use-project-names";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useAgentRuns } from "@/features/sandbox/hooks/use-sandbox-queries";
import { formatRelativeTime } from "@/features/sandbox/utils/format";
import { frameworkIcon } from "@/features/sandbox/utils/icons";
import { agentRunTone, stateLabel } from "@/features/sandbox/utils/states";
import { useNow } from "@/hooks/use-now";

import { useQuickRunsStore } from "../store/quick-runs-store";
import { FLOATING_CHAT_COPY, CARD_AGE_REFRESH_MS } from "../utils/constants";
import { quickRuns } from "../utils/quick-runs";

export type QuickRunItem = ReturnType<typeof useQuickRuns>["items"][number];

export const chatTitle = (run: AgentRun): string => run.title ?? promptTitle(run.prompt);

/** The cards of what was sent from here, newest first, each following its chat to the newest turn. */
export function useQuickRuns() {
  const ids = useQuickRunsStore((state) => state.ids);
  const settle = useQuickRunsStore((state) => state.settle);
  const runs = useAgentRuns();
  const inbox = useInbox();
  const projectName = useProjectLabel();
  const frameworks = useProjectFrameworks();
  const { sandbox } = useSandboxClient();
  const now = useNow(ids.length > 0, CARD_AGE_REFRESH_MS);

  const waiting = useMemo(
    () => new Set((inbox.data?.items ?? []).filter(needsAttention).map((item) => item.agentRunId)),
    [inbox.data],
  );
  const forkOf = useForkOrigin();
  const describe = useCallback(
    (key: string, run: AgentRun) => ({
      key,
      runId: run.id,
      title: chatTitle(run),
      fork: forkOf({ agentRunId: run.id, sessionId: run.sessionId }),
      project: projectName(run.projectId) ?? FLOATING_CHAT_COPY.noProject,
      projectIcon: frameworkIcon(run.projectId ? frameworks.get(run.projectId) : undefined),
      attention: Boolean(run.pendingQuestion) || waiting.has(run.id),
      needsMe: run.needsMe ?? false,
      running: run.state === "running",
      state: stateLabel(run.state),
      tone: agentRunTone(run.state),
      time: formatRelativeTime(run.endedAt ?? run.startedAt, now),
      agent: AGENT_DETAILS[run.agent],
    }),
    [projectName, frameworks, waiting, forkOf, now],
  );
  const items = useMemo(() => quickRuns(ids, runs.data ?? []).map(({ id, latest }) => describe(id, latest)), [ids, runs.data, describe]);

  return { items, machine: sandbox?.name ?? null, settle };
}
