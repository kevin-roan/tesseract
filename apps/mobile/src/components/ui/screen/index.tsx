import type { ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { useBannerSpace } from "../banner/use-banner-space";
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
    footer: {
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
  refreshing = false,
  onRefresh,
  avoidKeyboard = footer !== undefined,
  testID,
}: ScreenProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const insets = useScreenInsets(avoidKeyboard);
  const bannerSpace = useBannerSpace();

  return (
    <Animated.View
      style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }, insets.bottomStyle]}
      testID={testID}
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior="padding"
        enabled={avoidKeyboard && Platform.OS !== "ios"}
        keyboardVerticalOffset={bannerSpace}
      >
        {header ? (
          <Pressable accessible={false} onPress={Keyboard.dismiss}>
            {header}
          </Pressable>
        ) : null}
        {scroll ? (
          <ScrollView
            style={styles.fill}
            contentContainerStyle={[styles.grow, padded && styles.padded]}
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
          <View style={[styles.fill, padded && styles.padded]}>{children}</View>
        )}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </Animated.View>
  );
};

export default Screen;
