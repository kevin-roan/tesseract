import { StyleSheet } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ControlHeight, HitSlop, IconSize, MaxFontSizeMultiplier, Opacity, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";

export type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: Icon;
  count?: number;
  compact?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    chip: {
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
    disabled: { opacity: Opacity.disabled },
  });

/** One tab of a `PillTabs` or `SegmentedControl` row. */
const Chip = ({ label, selected, onPress, icon: IconComponent, count, compact, disabled = false, accessibilityHint, testID }: ChipProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const ink = selected ? "textInverse" : "textSecondary";
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      haptic={selected || disabled ? false : "selection"}
      hitSlop={HitSlop.sm}
      onPress={onPress}
      style={[styles.chip, compact && styles.compact, selected && styles.selected, disabled && styles.disabled]}
      testID={testID}
    >
      {IconComponent ? <IconComponent size={IconSize.sm} weight={selected ? "fill" : "regular"} color={theme.colors[ink]} /> : null}
      <Text variant="label" color={ink} numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
        {label}
      </Text>
      {count === undefined ? null : (
        <Text variant="bodySmall" color="textTertiary" tabular maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
          {count}
        </Text>
      )}
    </Pressable>
  );
};

export default Chip;
