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
  variant?: "pill" | "segmented";
  compact?: boolean;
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
      height: ControlHeight.md - spacing.xs,
      paddingHorizontal: spacing.base,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    compact: { height: ControlHeight.sm - spacing.xs, paddingHorizontal: spacing.md },
    selected: { backgroundColor: colors.text },
    track: {
      gap: spacing.xxs,
      padding: spacing.xxs + 1,
      borderRadius: radius.md,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    segment: { borderRadius: radius.sm, backgroundColor: "transparent", paddingHorizontal: spacing.md },
    segmentSelected: { backgroundColor: colors.backgroundSelected },
  });

const PillTabs = <T extends string>({ options, value, onChange, variant = "pill", compact, testID }: PillTabsProps<T>) => {
  const { styles } = useThemeStyles(createStyles);
  const segmented = variant === "segmented";
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist"
      style={styles.scroll}
      contentContainerStyle={[styles.row, segmented && styles.track]}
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
            style={[styles.pill, compact && styles.compact, segmented && styles.segment, selected && (segmented ? styles.segmentSelected : styles.selected)]}
            testID={testID ? `${testID}-${option.value}` : undefined}
          >
            <Text variant="label" color={selected ? (segmented ? "text" : "textInverse") : "textSecondary"} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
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
