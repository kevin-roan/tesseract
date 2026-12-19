import type { AgentRun, ClaudeSession } from "@tesseract/protocol";
import type { RecordRowProps } from "../../../../components/RecordRow";
import { CONVERSATIONS_LABELS as L } from "./labels";
import { sessionMeta, sessionStatus, sessionTitle } from "./model";

export function sessionRow(session: ClaudeSession, runs: readonly AgentRun[], onOpen: (session: ClaudeSession) => void, now?: number): RecordRowProps {
  const open = () => onOpen(session);
  return {
    icon: "agents",
    status: sessionStatus(session, runs),
    title: sessionTitle(session),
    subtitle: session.preview,
    meta: sessionMeta(session, now),
    actions: [{ id: "open", icon: "forward", label: L.open, onActivate: open }],
    onActivate: open,
  };
}
