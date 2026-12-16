import { memo } from "react";
import { StyleSheet, View } from "react-native";
import type { Verdict } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Card from "@/components/ui/card";
import Progress from "@/components/ui/progress";
import Text from "@/components/ui/text";
import { formatRelativeTime } from "@/features/sandbox/utils/format";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { verdictProgress, verdictSummary } from "../../utils/progress";
import { verdictStateMeta } from "../../utils/status";

export type VerdictCardProps = {
  verdict: Verdict;
  onPress?: (verdict: Verdict) => void;
  /** Hides the time and state badge, for the home strip. */
  compact?: boolean;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
    name: { flex: 1 },
    bottom: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  });

const VerdictCard = ({ verdict, onPress, compact = false, testID = `verdict-${verdict.id}` }: VerdictCardProps) => {
  const { styles } = useThemeStyles(createStyles);
  const progress = verdictProgress(verdict);
  const state = verdictStateMeta(verdict.state);
  const summary = verdictSummary(verdict);

  return (
    <Card
      onPress={onPress ? () => onPress(verdict) : undefined}
      accessibilityLabel={[verdict.name, progress.label, summary].join(", ")}
      testID={testID}
    >
      <View style={styles.top}>
        <Text variant="bodyStrong" numberOfLines={1} style={styles.name}>
          {verdict.name}
        </Text>
        {compact ? (
          <Text variant="bodySmall" color="textSecondary" tabular>
            {progress.label}
          </Text>
        ) : (
          <Badge label={state.label} tone={state.tone} icon={state.icon} />
        )}
      </View>
      <Progress value={progress.fraction} tone={progress.tone} label={compact ? undefined : progress.label} />
      <View style={styles.bottom}>
        <Text variant="caption" color={progress.attention > 0 ? "warning" : "textSecondary"} numberOfLines={1}>
          {summary}
        </Text>
        {compact ? null : (
          <Text variant="caption" color="textTertiary" tabular>
            {formatRelativeTime(verdict.updatedAt)}
          </Text>
        )}
      </View>
    </Card>
  );
};

export default memo(VerdictCard);
