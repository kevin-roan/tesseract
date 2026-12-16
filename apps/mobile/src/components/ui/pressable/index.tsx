import { Pressable as RNPressable, type PressableProps as RNPressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming, type AnimatedStyle } from "react-native-reanimated";

import { useHapticPress } from "@/hooks/use-haptic-press";
import type { HapticFeedback } from "@/lib/haptics";
import { motionTiming } from "@/lib/motion";
import { Durations, Opacity, PressScale } from "@/theme";

export type PressableProps = Omit<RNPressableProps, "style" | "onPress"> & {
  onPress?: () => void;
  /** Press feedback: `fade` dims (rows), `control`/`card` also sink. */
  feedback?: "fade" | keyof typeof PressScale | "none";
  haptic?: HapticFeedback | false;
  style?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
};

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

const Pressable = ({ onPress, feedback = "fade", haptic = false, style, disabled, onPressIn, onPressOut, ...rest }: PressableProps) => {
  const pressed = useSharedValue(0);
  const reduced = useReducedMotion();
  const press = useHapticPress(onPress, haptic !== false, haptic || undefined);
  const depth = feedback === "fade" || feedback === "none" || reduced ? 1 : PressScale[feedback];
  const dim = feedback === "none" ? 1 : Opacity.pressed;

  const animated = useAnimatedStyle(() => ({
    opacity: 1 - (1 - dim) * pressed.value,
    transform: [{ scale: 1 - (1 - depth) * pressed.value }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPress={press}
      onPressIn={(event) => {
        pressed.set(withTiming(1, motionTiming(Durations.fastest)));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.set(withTiming(0, motionTiming(Durations.fast)));
        onPressOut?.(event);
      }}
      style={[style, animated]}
    />
  );
};

export default Pressable;
