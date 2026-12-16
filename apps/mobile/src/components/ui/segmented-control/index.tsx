import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ControlHeight, IconSize, MaxFontSizeMultiplier, Opacity, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";

export type Segment<T extends string> = {
  value: T;
  label: string;
  icon?: Icon;
  /** Shown as a pill after the label when above zero. */
  count?: number;
  accessibilityHint?: string;
  disabled?: boolean;
};

export type SegmentedControlProps<T extends string> = {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
  testID?: string;
};

const INSET = 2;

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    track: { flexDirection: "row", padding: INSET, borderRadius: radius.lg, backgroundColor: colors.backgroundElement },
    segment: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs + spacing.xxs,
      height: ControlHeight.sm - INSET * 2,
      borderRadius: radius.md,
    },
    disabled: { opacity: Opacity.disabled },
    selected: { backgroundColor: colors.surfaceElevated, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderStrong },
    count: { minWidth: IconSize.sm, paddingHorizontal: spacing.xs, borderRadius: radius.full, backgroundColor: colors.infoMuted, alignItems: "center" },
  });

const SegmentedControl = <T extends string>({ segments, value, onChange, accessibilityLabel, testID }: SegmentedControlProps<T>) => {
  const { theme, styles } = useThemeStyles(createStyles);
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={styles.track} testID={testID}>
      {segments.map(({ value: segment, label, icon: IconComponent, count = 0, accessibilityHint, disabled = false }) => {
        const selected = segment === value;
        const ink = selected ? "text" : "textSecondary";
        return (
          <Pressable
            key={segment}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityHint={accessibilityHint}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            haptic={selected || disabled ? false : "selection"}
            onPress={() => onChange(segment)}
            style={[styles.segment, selected && styles.selected, disabled && styles.disabled]}
            testID={testID ? `${testID}-${segment}` : undefined}
          >
            {IconComponent ? <IconComponent size={IconSize.sm} weight={selected ? "fill" : "regular"} color={theme.colors[ink]} /> : null}
            <Text variant="label" color={ink} numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
              {label}
            </Text>
            {count > 0 ? (
              <View style={styles.count}>
                <Text variant="caption" color="info" tabular maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
                  {count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
};

export default SegmentedControl;
