import { useEffect } from "react";
import { LinkSimpleIcon } from "phosphor-react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { useAppTheme } from "@/hooks/use-app-theme";
import { ToneColors, type Tone } from "@/lib/tone";
import { DotSize, LoopMotion } from "@/theme";

export type StatusDotProps = {
  tone: Tone;
  /** Pulses while something is live. */
  live?: boolean;
  size?: keyof typeof DotSize;
  label?: string;
};

/** Healthy and connected states show a link icon rather than a green dot. */
const LINK_SIZE = { sm: 12, md: 14 } as const satisfies Record<keyof typeof DotSize, number>;

const StatusDot = ({ tone, live = false, size = "md", label }: StatusDotProps) => {
  const { colors, radius } = useAppTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  const pulsing = live && !reduced;

  useEffect(() => {
    if (!pulsing) return;
    opacity.set(withRepeat(withTiming(LoopMotion.pulseFloor, { duration: LoopMotion.pulse / 2 }), -1, true));
    return () => {
      cancelAnimation(opacity);
      opacity.set(1);
    };
  }, [pulsing, opacity]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));

  if (tone === "success") {
    return (
      <Animated.View
        accessibilityLabel={label}
        accessibilityElementsHidden={label === undefined}
        importantForAccessibility={label === undefined ? "no-hide-descendants" : "auto"}
        style={animated}
      >
        <LinkSimpleIcon size={LINK_SIZE[size]} weight="bold" color={colors[ToneColors[tone].foreground]} />
      </Animated.View>
    );
  }

  return (
    <Animated.View
      accessibilityLabel={label}
      style={[{ width: DotSize[size], height: DotSize[size], borderRadius: radius.full, backgroundColor: colors[ToneColors[tone].foreground] }, animated]}
    />
  );
};

export default StatusDot;
