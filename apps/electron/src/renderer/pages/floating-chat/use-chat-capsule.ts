import { useAgentRuns } from "../../features/agents/hooks/use-agent-runs";
import { useNow } from "../../features/agents/hooks/use-now";
import { capsuleSummary, type CapsuleSummary } from "./capsule-summary";
import { CAPSULE } from "./constants";

export function useChatCapsule(hasDraft: boolean): CapsuleSummary {
  const { runs } = useAgentRuns();
  const now = useNow(CAPSULE.tickMs);
  return capsuleSummary(runs ?? [], hasDraft, now);
}
