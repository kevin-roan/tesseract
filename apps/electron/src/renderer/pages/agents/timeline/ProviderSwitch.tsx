import type { AgentRun } from "@tesseract/protocol";
import { AgentLogo } from "../../../components/AgentLogo";
import { Text } from "../../../components/Text";
import { useAgentProviders } from "../../../features/agents/hooks/use-agent-providers";
import { HANDOFF_LABELS } from "../../../features/agents/labels";
import { runProvider } from "../../../features/agents/providers";
import styles from "./RunTimeline.module.css";

/** Where a copied chat went on with another provider. */
export function ProviderSwitch({ run }: { run: AgentRun }) {
  const { settings } = useAgentProviders();
  return (
    <div className={styles.providerSwitch}>
      <AgentLogo agent={run.agent} />
      <Text variant="caption" color="text-secondary">
        {HANDOFF_LABELS.switched(runProvider(settings, run).name)}
      </Text>
    </div>
  );
}
