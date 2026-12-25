import type { AgentRun, ClaudeSession } from "@tesseract/protocol";
import type { RecordRowProps } from "../../../../components/RecordRow";
import type { ForkLookup } from "../../../../features/agents/model";
import { CONVERSATIONS_LABELS as L } from "./labels";
import { sessionMeta, sessionNeedsMe, sessionStatus, sessionTitle } from "./model";

export function sessionRow(session: ClaudeSession, runs: readonly AgentRun[], forkOf: ForkLookup, onOpen: (session: ClaudeSession) => void, now?: number): RecordRowProps {
  const open = () => onOpen(session);
  return {
    icon: "agents",
    status: sessionStatus(session, runs),
    needsMe: sessionNeedsMe(session, runs),
    title: sessionTitle(session),
    fork: forkOf({ id: session.agentRunId ?? "", sessionId: session.sessionId }),
    subtitle: session.preview,
    meta: sessionMeta(session, now),
    actions: [{ id: "open", icon: "forward", label: L.open, onActivate: open }],
    onActivate: open,
  };
}
