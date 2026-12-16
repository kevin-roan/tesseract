import { View } from "react-native";

import ListSection, { type ListSectionProps } from "@/components/ui/list-section";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors } from "@/lib/tone";

import type { DetailItem } from "../../types";
import createStyles from "./styles";

export type DetailSectionProps = Omit<ListSectionProps, "children"> & { items: readonly DetailItem[] };

const DetailSection = ({ items, ...section }: DetailSectionProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <ListSection {...section}>
      {items.map(({ id, label, value, monospace, tone }) => (
        <View
          key={id}
          accessible
          accessibilityLabel={`${label}: ${value}`}
          style={styles.row}
          testID={section.testID ? `${section.testID}-${id}` : undefined}
        >
          <Text variant="bodySmall" color="textSecondary" style={styles.label}>
            {label}
          </Text>
          <Text
            variant={monospace ? "code" : "bodySmall"}
            color={tone ? ToneColors[tone].foreground : "text"}
            numberOfLines={2}
            selectable
            style={styles.value}
          >
            {value}
          </Text>
        </View>
      ))}
    </ListSection>
  );
};

export default DetailSection;
