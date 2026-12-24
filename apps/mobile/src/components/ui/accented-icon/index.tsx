import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { BorderWidth, DotSize, IconSize, type Theme, type ThemeColor } from "@/theme";

export type AccentedIconProps = {
  icon: Icon;
  color?: ThemeColor;
  /** Any CSS color; draws a dot on the icon's corner. */
  accent?: string | null;
  testID?: string;
};

const createStyles = ({ colors, radius }: Theme) =>
  StyleSheet.create({
    root: { minWidth: IconSize.md, alignItems: "center" },
    dot: {
      position: "absolute",
      right: -BorderWidth.thick,
      bottom: -BorderWidth.thick,
      width: DotSize.md,
      height: DotSize.md,
      borderRadius: radius.full,
      borderWidth: BorderWidth.thin,
      borderColor: colors.surface,
    },
  });

/** A row's leading icon with an optional color dot, to tell two entries with the same icon apart. */
const AccentedIcon = ({ icon: IconComponent, color = "textSecondary", accent, testID }: AccentedIconProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.root} testID={testID}>
      <IconComponent size={IconSize.md} color={theme.colors[color]} />
      {accent ? <View style={[styles.dot, { backgroundColor: accent }]} /> : null}
    </View>
  );
};

export default AccentedIcon;
