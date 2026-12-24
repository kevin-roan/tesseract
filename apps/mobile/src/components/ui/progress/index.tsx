import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { motionTiming } from "@/lib/motion";
import { ToneColors, type Tone } from "@/lib/tone";
import type { Theme } from "@/theme";

import Text from "../text";

export type ProgressProps = {
  /** 0 to 1. */
  value: number;
  label?: string;
  detail?: string;
  /** Defaults to `label`. */
  accessibilityLabel?: string;
  tone?: Tone;
  testID?: string;
};

const createStyles = ({ colors, spacing, radius }: Theme) =>
  StyleSheet.create({
    root: { gap: spacing.xs + spacing.xxs },
    labels: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
    track: { height: spacing.xs, borderRadius: radius.full, backgroundColor: colors.backgroundSelected, overflow: "hidden" },
    fill: { flex: 1, borderRadius: radius.full, transformOrigin: "left" },
  });

const Progress = ({ value, label, detail, accessibilityLabel = label, tone, testID }: ProgressProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const fraction = Math.min(1, Math.max(0, value));
  const scale = useSharedValue(fraction);

  useEffect(() => {
    scale.set(withTiming(fraction, motionTiming()));
  }, [fraction, scale]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scaleX: scale.value }] }));
  const color = tone ? theme.colors[ToneColors[tone].foreground] : theme.colors.accent;

  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
      testID={testID}
    >
      {label || detail ? (
        <View style={styles.labels}>
          {label ? <Text variant="bodySmall">{label}</Text> : null}
          {detail ? (
            <Text variant="bodySmall" color="textSecondary" tabular>
              {detail}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: color }, animated]} />
      </View>
    </View>
  );
};

export default Progress;
