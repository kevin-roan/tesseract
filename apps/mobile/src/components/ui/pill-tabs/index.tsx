import { ScrollView, StyleSheet } from "react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import Chip from "./chip";

export type PillTab<T extends string> = { value: T; label: string; count?: number };

export type PillTabsProps<T extends string> = {
  options: readonly PillTab<T>[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    scroll: { flexGrow: 0 },
    row: { gap: spacing.sm },
  });

const PillTabs = <T extends string>({ options, value, onChange, compact, testID }: PillTabsProps<T>) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist"
      style={styles.scroll}
      contentContainerStyle={styles.row}
      testID={testID}
    >
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          count={option.count}
          compact={compact}
          selected={option.value === value}
          onPress={() => onChange(option.value)}
          testID={testID ? `${testID}-${option.value}` : undefined}
        />
      ))}
    </ScrollView>
  );
};

export default PillTabs;
