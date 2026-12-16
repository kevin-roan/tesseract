import { useContext } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors } from "@/lib/tone";
import { ToneIcons } from "@/lib/tone-icon";
import { BorderWidth, Durations, HitSlop, IconSize, ShellSize, Shadows, ZIndex, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";
import { useToast } from "./use-toast";

export { showToast, type ToastInput } from "./store";

const createStyles = ({ colors, spacing, radius, gutter }: Theme) =>
  StyleSheet.create({
    layer: { position: "absolute", left: gutter, right: gutter, zIndex: ZIndex.toast, alignItems: "center" },
    toast: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      maxWidth: ShellSize.emptyMaxWidth,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderRadius: radius.lg,
      borderWidth: BorderWidth.thin,
      borderColor: colors.border,
      backgroundColor: colors.surfaceElevated,
      ...Shadows.level3,
    },
    message: { flexShrink: 1 },
  });

/** Mounted once in the root layout; shows the latest `showToast`. */
const ToastHost = () => {
  const { theme, styles } = useThemeStyles(createStyles);
  const insets = useContext(SafeAreaInsetsContext);
  const { toast, dismiss } = useToast();

  if (!toast) return null;
  const { id, message, tone = "neutral", actionLabel, onAction } = toast;
  const IconComponent = ToneIcons[tone];

  return (
    <View style={[styles.layer, { bottom: (insets?.bottom ?? 0) + ShellSize.tabBar + theme.spacing.md }]} pointerEvents="box-none">
      <Animated.View
        key={id}
        entering={FadeIn.duration(Durations.fast).reduceMotion(ReduceMotion.System)}
        exiting={FadeOut.duration(Durations.fast).reduceMotion(ReduceMotion.System)}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={styles.toast}
        testID="toast"
      >
        <IconComponent size={IconSize.sm} color={theme.colors[ToneColors[tone].foreground]} />
        <Text variant="bodySmall" style={styles.message}>
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            hitSlop={HitSlop.lg}
            onPress={() => {
              dismiss();
              onAction();
            }}
          >
            <Text variant="label" color="accentStrong">
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
};

export default ToastHost;
