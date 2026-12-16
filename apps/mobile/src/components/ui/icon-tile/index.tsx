import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { Icon, IconWeight } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors, type Tone } from "@/lib/tone";
import { AvatarSize, BorderWidth, IconSize, type Theme } from "@/theme";

export type IconTileProps = {
  icon: Icon;
  tone?: Tone;
  weight?: IconWeight;
  size?: keyof typeof AvatarSize;
  /** Bottom-right corner, e.g. a status dot. */
  badge?: ReactNode;
  testID?: string;
};

const ICON_RATIO = 0.56;

const createStyles = ({ colors, radius }: Theme) =>
  StyleSheet.create({
    tile: { alignItems: "center", justifyContent: "center", borderRadius: radius.lg },
    badge: {
      position: "absolute",
      right: -BorderWidth.thick,
      bottom: -BorderWidth.thick,
      borderRadius: radius.full,
      borderWidth: BorderWidth.thick,
      borderColor: colors.background,
      backgroundColor: colors.background,
    },
  });

const IconTile = ({ icon: IconComponent, tone = "neutral", weight = "duotone", size = "sm", badge, testID }: IconTileProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { foreground, background } = ToneColors[tone];
  const box = AvatarSize[size];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <View style={[styles.tile, { width: box, height: box, backgroundColor: theme.colors[background] }]}>
        <IconComponent size={Math.max(IconSize.xs, Math.round(box * ICON_RATIO))} weight={weight} color={theme.colors[foreground]} />
      </View>
      {badge ? <View style={styles.badge}>{badge}</View> : null}
    </View>
  );
};

export default IconTile;
