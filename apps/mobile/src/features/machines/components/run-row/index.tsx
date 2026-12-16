import { StyleSheet, View } from "react-native";
import type { AgentRun } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Card from "@/components/ui/card";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { agentRunMeta } from "@/features/sandbox/utils/describe";
import { agentRunTone, stateLabel } from "@/features/sandbox/utils/states";
import type { Theme } from "@/theme";

export type RunRowProps = { run: AgentRun; projectName: string | null; onPress: () => void };

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    card: { gap: spacing.sm },
    head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  });

const RunRow = ({ run, projectName, onPress }: RunRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Card onPress={onPress} style={styles.card} accessibilityLabel={run.prompt} testID={`run-${run.id}`}>
      <View style={styles.head}>
        <Badge label={stateLabel(run.state)} tone={agentRunTone(run.state)} />
      </View>
      <Text variant="bodyStrong" color="text" numberOfLines={2}>
        {run.prompt}
      </Text>
      <Text variant="caption" color="textTertiary" numberOfLines={1}>
        {agentRunMeta(run, projectName)}
      </Text>
    </Card>
  );
};

export default RunRow;
