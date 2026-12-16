import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors, type Tone } from "@/lib/tone";
import { IconSize, MaxFontSizeMultiplier, type Theme } from "@/theme";

import Text from "../text";

export type BadgeProps = {
  label: string;
  tone?: Tone;
  icon?: Icon;
  /** Centers it on the line of a row (e.g. next to a title) instead of pinning it to the top. */
  inline?: boolean;
  testID?: string;
};

const createStyles = ({ spacing, radius }: Theme) =>
  StyleSheet.create({
    badge: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: spacing.xs,
      borderRadius: radius.xs,
      paddingHorizontal: spacing.xs + spacing.xxs,
      paddingVertical: spacing.xxs,
    },
    inline: { alignSelf: "center" },
  });

const Badge = ({ label, tone = "neutral", icon: IconComponent, inline = false, testID }: BadgeProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { foreground, background } = ToneColors[tone];
  return (
    <View style={[styles.badge, inline && styles.inline, { backgroundColor: theme.colors[background] }]} testID={testID}>
      {IconComponent ? <IconComponent size={IconSize.xs} color={theme.colors[foreground]} /> : null}
      <Text variant="caption" color={foreground} numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
        {label}
      </Text>
    </View>
  );
};

export default Badge;
