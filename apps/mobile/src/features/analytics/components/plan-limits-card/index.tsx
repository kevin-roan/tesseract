import { useMemo } from "react";
import { View } from "react-native";

import Card from "@/components/ui/card";
import Text from "@/components/ui/text";
import { useAppTheme } from "@/hooks/use-app-theme";
import { MaxFontSizeMultiplier } from "@/theme";

import type { AccountLimitsView, LimitTone } from "../../utils/limits";
import createStyles from "./styles";

export type PlanLimitsCardProps = {
  accounts: AccountLimitsView[];
  testID?: string;
};

const PlanLimitsCard = ({ accounts, testID }: PlanLimitsCardProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const toneColor: Record<LimitTone, string> = {
    ok: theme.chart.status.success,
    warning: theme.chart.status.warning,
    danger: theme.chart.status.danger,
  };

  return (
    <Card padded={false} style={styles.card} testID={testID}>
      <Text variant="h4" accessibilityRole="header" maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
        Claude plan usage
      </Text>
      {accounts.map((account) => (
        <View key={account.accountId} style={styles.account}>
          {accounts.length > 1 ? (
            <Text variant="label" color="textSecondary" numberOfLines={1}>
              {account.name}
            </Text>
          ) : null}
          {account.error ? (
            <Text variant="bodySmall" color="textSecondary">
              {account.error}
            </Text>
          ) : null}
          {account.rows.map((item) => (
            <View
              key={item.id}
              style={styles.row}
              accessible
              accessibilityLabel={`${item.label}, ${item.percent} used. ${item.reset}`}
              testID={testID ? `${testID}-${account.accountId}-${item.id}` : undefined}
            >
              <View style={styles.line}>
                <Text variant="body">{item.label}</Text>
                <Text variant="body">{item.percent}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${item.ratio * 100}%`, backgroundColor: toneColor[item.tone] }]} />
              </View>
              <Text variant="caption" color="textTertiary">
                {item.reset}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
};

export default PlanLimitsCard;
