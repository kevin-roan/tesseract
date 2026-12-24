import type { AgentRunChoice } from "@tesseract/protocol";
import { runProvider, savedChoice } from "../providers";
import { useAgentProviders } from "./use-agent-providers";

/** The provider a saved choice names; null when it is left to the default one. */
export function useChoiceName(saved: AgentRunChoice | null): string | null {
  const { settings } = useAgentProviders();
  const choice = savedChoice(saved);
  return choice ? runProvider(settings, choice).name : null;
}
