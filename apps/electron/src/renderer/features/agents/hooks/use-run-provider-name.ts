import { runProvider } from "../providers";
import { useAgentProviders } from "./use-agent-providers";
import { useAgentRuns } from "./use-agent-runs";

/** The provider that ran a listed run; null while the run is not known. */
export function useRunProviderName(runId: string | null): string | null {
  const { settings } = useAgentProviders();
  const run = useAgentRuns().runs?.find(({ id }) => id === runId);
  return run ? runProvider(settings, run).name : null;
}
