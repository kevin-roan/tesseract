import type { ReactNode } from "react";
import { Keyboard, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { useScreenInsets } from "./use-screen-insets";

export type ScreenProps = {
  children: ReactNode;
  header?: ReactNode;
  /** Docked under the content, e.g. a composer. */
  footer?: ReactNode;
  /** Turn off for a screen that is one list or a terminal. */
  scroll?: boolean;
  /** Gutter, section gap and centered reading width. Off for full-bleed content. */
  padded?: boolean;
  /** Tighter gaps, for a screen that opens with tabs right under its header. */
  dense?: boolean;
  /** For a route presented as a modal. */
  modal?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  avoidKeyboard?: boolean;
  testID?: string;
};

const createStyles = ({ colors, spacing, gutter, maxContentWidth }: Theme) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    fill: { flex: 1 },
    grow: { flexGrow: 1 },
    padded: {
      width: "100%",
      maxWidth: maxContentWidth,
      alignSelf: "center",
      paddingHorizontal: gutter,
      paddingVertical: spacing.base,
      gap: spacing.lg,
    },
    dense: { paddingTop: spacing.xs, gap: spacing.md },
    // Shrinks once the keyboard leaves less room than it needs, so a tall footer scrolls inside instead of running under it.
    footer: {
      flexShrink: 1,
      width: "100%",
      maxWidth: maxContentWidth,
      alignSelf: "center",
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.sm,
      paddingTop: spacing.xs,
    },
  });

const Screen = ({
  children,
  header,
  footer,
  scroll = true,
  padded = scroll,
  dense = false,
  modal = false,
  refreshing = false,
  onRefresh,
  avoidKeyboard = footer !== undefined,
  testID,
}: ScreenProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const insets = useScreenInsets(avoidKeyboard, modal);

  return (
    <Animated.View
      style={[styles.root, { paddingTop: insets.top + (modal ? theme.spacing.sm : 0), paddingLeft: insets.left, paddingRight: insets.right }, insets.bottomStyle]}
      testID={testID}
    >
      {header ? (
        <Pressable accessible={false} onPress={Keyboard.dismiss}>
          {header}
        </Pressable>
      ) : null}
      {scroll ? (
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.grow, padded && styles.padded, padded && dense && styles.dense]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.textSecondary} /> : undefined
          }
          testID={testID ? `${testID}-scroll` : undefined}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, padded && styles.padded, padded && dense && styles.dense]}>{children}</View>
      )}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </Animated.View>
  );
};

export default Screen;
