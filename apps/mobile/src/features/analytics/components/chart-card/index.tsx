import { useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";

import Pressable from "@/components/ui/pressable";
import Card from "@/components/ui/card";
import Text from "@/components/ui/text";
import { useAppTheme } from "@/hooks/use-app-theme";
import { HitSlop, MaxFontSizeMultiplier } from "@/theme";

import createStyles from "./styles";

export type ChartCardProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  /** Rendered in place of the chart when the reader asks for the table view. */
  table?: ReactNode;
  testID?: string;
};

const ChartCard = ({ title, subtitle, children, table, testID }: ChartCardProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [showTable, setShowTable] = useState(false);
  const tableShown = showTable && table !== undefined;

  return (
    <Card padded={false} style={styles.card} testID={testID}>
      <View style={styles.head}>
        <Text
          variant="h4"
          accessibilityRole="header"
          numberOfLines={2}
          maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodySmall" color="textSecondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View>{tableShown ? table : children}</View>
      {table ? (
        <View style={styles.footer}>
          <Pressable
              feedback="control"
            accessibilityRole="button"
            accessibilityLabel={showTable ? `Show ${title} as a chart` : `Show ${title} as a table`}
            hitSlop={HitSlop.md}
            onPress={() => setShowTable((value) => !value)}
            style={styles.toggle}
          >
            <Text variant="label" maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
              {showTable ? "Show chart" : "Show table"}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </Card>
  );
};

export default ChartCard;
