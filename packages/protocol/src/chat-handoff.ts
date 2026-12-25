import { enabledProviders } from "./providers";
import type { AgentRun } from "./schemas/agent";
import type { Provider, ProviderSettings } from "./schemas/providers";

/** What the message of a handoff starts out as; the user can change it. */
export const HANDOFF_PROMPT = "Continue this chat where it stopped and finish the pending tasks.";

type HandoffRun = Pick<AgentRun, "agent" | "providerId" | "state" | "sessionId">;

/** Providers a copy of `run`'s chat can go on with: every other one that is ready. Empty while the turn runs or when the controller cannot do it. */
export function handoffProviders(settings: ProviderSettings | undefined, run: HandoffRun): Provider[] {
  if (!settings?.handoff || run.state === "running" || !run.sessionId) return [];
  const own = run.providerId ?? run.agent;
  return enabledProviders(settings).filter(({ id, state }) => id !== own && state === "ready");
}
