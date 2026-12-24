import type { AgentKind } from "@tesseract/protocol";
import { AgentLogo } from "../AgentLogo";
import { ClaudeMark } from "../ClaudeMark";

export interface AgentBadgeProps {
  agent?: AgentKind;
  size?: number;
}

/** The agent's mark at the start of a panel; Claude's own badge until the agent is known. */
export function AgentBadge({ agent = "claude", size = 22 }: AgentBadgeProps) {
  return agent === "claude" ? <ClaudeMark size={size} badge /> : <AgentLogo agent={agent} size={size} />;
}
