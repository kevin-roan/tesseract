import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { DotSize, IconSize, MaxFontSizeMultiplier, ShellSize, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";

export type TabBarItem = { key: string; label: string; icon: Icon; focused: boolean; badge?: boolean; onPress: () => void };

export type TabBarProps = { items: readonly TabBarItem[]; testID?: string };

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    bar: {
      flexDirection: "row",
      backgroundColor: colors.background,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    tab: { flex: 1, height: ShellSize.tabBar, alignItems: "center", justifyContent: "center", gap: spacing.xxs },
    dot: {
      position: "absolute",
      top: -spacing.xxs,
      right: -spacing.xs,
      width: DotSize.sm,
      height: DotSize.sm,
      borderRadius: radius.full,
      backgroundColor: colors.notification,
    },
  });

const TabBar = ({ items, testID = "tab-bar" }: TabBarProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}
      testID={testID}
    >
      {items.map(({ key, label, icon: IconComponent, focused, badge = false, onPress }) => {
        const ink = focused ? "text" : "textTertiary";
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityLabel={badge ? `${label}, unread` : label}
            accessibilityState={{ selected: focused }}
            haptic={focused ? false : "selection"}
            onPress={onPress}
            style={styles.tab}
            testID={`tab-${key}`}
          >
            <View>
              <IconComponent size={IconSize.lg - DotSize.sm / 2} weight={focused ? "fill" : "regular"} color={theme.colors[ink]} />
              {badge ? <View style={styles.dot} /> : null}
            </View>
            <Text variant="caption" color={ink} numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

export default TabBar;
