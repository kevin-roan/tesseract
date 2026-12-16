import { SparkleIcon } from "phosphor-react-native";
import type { AgentRun } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import { agentRunMeta } from "@/features/sandbox/utils/describe";
import { agentRunTone, stateLabel } from "@/features/sandbox/utils/states";

export type RunRowProps = { run: AgentRun; projectName: string | null; onPress: () => void };

const RunRow = ({ run, projectName, onPress }: RunRowProps) => (
  <Row
    icon={SparkleIcon}
    title={run.prompt}
    subtitle={agentRunMeta(run, projectName)}
    trailing={<Badge label={stateLabel(run.state)} tone={agentRunTone(run.state)} />}
    onPress={onPress}
    testID={`run-${run.id}`}
  />
);

export default RunRow;
