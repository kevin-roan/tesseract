import { useCallback, useMemo } from "react";
import { router } from "expo-router";
import type { ClaudeSession } from "@tesseract/protocol";

import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";

import { sessionTarget, type SessionTarget } from "../utils/sessions";

const resume = (sessionId: string) => router.push({ pathname: "/chats/[id]", params: { id: sessionId } });
const list = () => router.push("/chats");

export function useChatNavigation() {
  const nav = useSandboxNavigation();

  const openTarget = useCallback(
    (target: SessionTarget) => {
      if (target.kind === "agentRun") nav.agentRun(target.id);
      else if (target.kind === "terminal") nav.terminal(target.id);
      else resume(target.id);
    },
    [nav],
  );
  const open = useCallback(
    (session: Pick<ClaudeSession, "sessionId" | "agentRunId" | "terminalId">) => openTarget(sessionTarget(session)),
    [openTarget],
  );

  return useMemo(() => ({ open, openTarget, resume, list, newChat: () => nav.newAgentRun() }), [open, openTarget, nav]);
}
