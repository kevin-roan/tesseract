import { StyleSheet, View } from "react-native";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize, MaxFontSizeMultiplier, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";

export type Tile = { id: string; title: string; subtitle?: string; icon: Icon; onPress: () => void };

export type TileGridProps = { tiles: readonly Tile[]; testID?: string };

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
    tile: {
      flexGrow: 1,
      flexBasis: "46%",
      gap: spacing.lg,
      padding: spacing.base,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    badge: {
      width: IconSize.xl + spacing.sm,
      height: IconSize.xl + spacing.sm,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.full,
      backgroundColor: colors.backgroundElement,
    },
  });

const TileGrid = ({ tiles, testID }: TileGridProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.grid} testID={testID}>
      {tiles.map(({ id, title, subtitle, icon: IconComponent, onPress }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityLabel={[title, subtitle].filter(Boolean).join(", ")}
          feedback="card"
          haptic="tap"
          onPress={onPress}
          style={styles.tile}
          testID={`machine-${id}`}
        >
          <View style={styles.badge}>
            <IconComponent size={IconSize.md} color={theme.colors.text} />
          </View>
          <View>
            <Text variant="bodyStrong" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </Pressable>
      ))}
    </View>
  );
};

export default TileGrid;
