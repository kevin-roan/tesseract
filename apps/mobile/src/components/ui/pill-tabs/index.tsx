import { ScrollView, StyleSheet } from "react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { BorderWidth, ControlHeight, HitSlop, MaxFontSizeMultiplier, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";

export type PillTab<T extends string> = { value: T; label: string; count?: number };

export type PillTabsProps<T extends string> = {
  options: readonly PillTab<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
};

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    scroll: { flexGrow: 0 },
    row: { gap: spacing.sm },
    pill: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.xs + spacing.xxs,
      height: ControlHeight.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
    },
    selected: { backgroundColor: colors.backgroundSelected, borderColor: colors.borderStrong },
  });

const PillTabs = <T extends string>({ options, value, onChange, testID }: PillTabsProps<T>) => {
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
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            haptic={selected ? false : "selection"}
            hitSlop={HitSlop.sm}
            onPress={() => onChange(option.value)}
            style={[styles.pill, selected && styles.selected]}
            testID={testID ? `${testID}-${option.value}` : undefined}
          >
            <Text variant="label" color={selected ? "text" : "textSecondary"} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
              {option.label}
            </Text>
            {option.count === undefined ? null : (
              <Text variant="bodySmall" color="textTertiary" tabular maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
                {option.count}
              </Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

export default PillTabs;
