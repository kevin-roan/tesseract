import { useMemo } from "react";
import { View } from "react-native";

import Card from "@/components/ui/card";
import Text from "@/components/ui/text";
import { useAppTheme } from "@/hooks/use-app-theme";
import { MaxFontSizeMultiplier } from "@/theme";

import type { Kpi } from "../../utils/view-model";
import createStyles from "./styles";

export type KpiGridProps = {
  items: Kpi[];
  testID?: string;
};

type KpiTileProps = {
  item: Kpi;
  styles: ReturnType<typeof createStyles>;
  testID?: string;
};

const KpiTile = ({ item, styles, testID }: KpiTileProps) => {
  return (
    <View
      style={styles.cell}
      accessible
      accessibilityLabel={`${item.label}, ${item.value}. ${item.caption}`}
      testID={testID}
    >
      <Card padded={false} style={styles.tile}>
        <Text
          variant="label"
          color="textSecondary"
          numberOfLines={1}
          maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
        >
          {item.label}
        </Text>
        <Text variant="metricSmall" numberOfLines={1} adjustsFontSizeToFit>
          {item.value}
        </Text>
        <Text variant="caption" color="textTertiary" numberOfLines={2}>
          {item.caption}
        </Text>
      </Card>
    </View>
  );
};

const KpiGrid = ({ items, testID }: KpiGridProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.grid} testID={testID}>
      {items.map((item) => (
        <KpiTile
          key={item.id}
          item={item}
          styles={styles}
          testID={testID ? `${testID}-${item.id}` : undefined}
        />
      ))}
    </View>
  );
};

export default KpiGrid;
