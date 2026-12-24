import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { XIcon, type Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Tone } from "@/lib/tone";
import { BorderWidth, ControlHeight, HitSlop, IconSize, MaxFontSizeMultiplier, type Theme, type ThemeColor } from "@/theme";

import Pressable from "../pressable";
import StatusDot from "../status-dot";
import Text from "../text";

export type ChipProps = {
  label: string;
  icon?: Icon;
  /** Defaults to the label's color. */
  iconColor?: ThemeColor;
  /** Leading status dot. */
  tone?: Tone;
  selected?: boolean;
  onPress?: () => void;
  onRemove?: () => void;
  removeLabel?: string;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
};

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    chip: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: spacing.xs + spacing.xxs,
      minHeight: ControlHeight.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
    },
    selected: { backgroundColor: colors.backgroundSelected, borderColor: colors.borderStrong },
    label: { flexShrink: 1 },
  });

const ChipBody = ({ label, icon: IconComponent, iconColor, tone, selected, children }: Pick<ChipProps, "label" | "icon" | "iconColor" | "tone" | "selected"> & { children?: ReactNode }) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const ink = selected ? "text" : "textSecondary";
  return (
    <>
      {tone ? <StatusDot tone={tone} size="sm" /> : null}
      {IconComponent ? <IconComponent size={IconSize.xs} color={theme.colors[iconColor ?? ink]} /> : null}
      <Text variant="bodySmall" color={ink} numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.label}>
        {label}
      </Text>
      {children}
    </>
  );
};

const Chip = ({ onPress, onRemove, removeLabel, disabled, accessibilityHint, testID, ...body }: ChipProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const style = [styles.chip, body.selected && styles.selected];
  const remove = onRemove ? (
    <Pressable accessibilityRole="button" accessibilityLabel={removeLabel ?? `Remove ${body.label}`} hitSlop={HitSlop.lg} onPress={onRemove}>
      <XIcon size={IconSize.xs} color={theme.colors.textTertiary} />
    </Pressable>
  ) : null;

  if (!onPress) {
    return (
      <View style={style} testID={testID}>
        <ChipBody {...body}>{remove}</ChipBody>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={body.label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected: body.selected, disabled }}
      disabled={disabled}
      hitSlop={HitSlop.sm}
      haptic="selection"
      onPress={onPress}
      style={style}
      testID={testID}
    >
      <ChipBody {...body}>{remove}</ChipBody>
    </Pressable>
  );
};

export default Chip;
