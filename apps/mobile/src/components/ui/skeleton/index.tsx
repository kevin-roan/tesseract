import { useEffect } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ControlHeight, IconSize, LoopMotion, Opacity, type Theme } from "@/theme";

export type SkeletonProps = { width?: DimensionValue; height?: number; round?: boolean };
export type SkeletonRowsProps = { count?: number; testID?: string };

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: colors.backgroundElement, borderRadius: radius.xs },
    round: { borderRadius: radius.full },
    row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.base },
    lines: { flex: 1, gap: spacing.sm },
  });

const Skeleton = ({ width = "100%", height = IconSize.xs, round = false }: SkeletonProps) => {
  const { styles } = useThemeStyles(createStyles);
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    opacity.set(withRepeat(withTiming(Opacity.muted, { duration: LoopMotion.pulse / 2 }), -1, true));
    return () => cancelAnimation(opacity);
  }, [opacity, reduced]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.bar, { width, height }, round && styles.round, animated]} />;
};

export const SkeletonRows = ({ count = 3, testID }: SkeletonRowsProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" testID={testID}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.row}>
          <Skeleton width={ControlHeight.sm} height={ControlHeight.sm} />
          <View style={styles.lines}>
            <Skeleton width="60%" />
            <Skeleton width="40%" />
          </View>
        </View>
      ))}
    </View>
  );
};

export default Skeleton;
