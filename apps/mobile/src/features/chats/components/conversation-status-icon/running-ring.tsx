import { useEffect } from "react";
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import { LoopMotion } from "@/theme";

import { ringGeometry, RUNNING_RING } from "../../utils/status-icon";

export type RunningRingProps = { size: number; color: string };

const RunningRing = ({ size, color }: RunningRingProps) => {
  const rotation = useSharedValue(0);
  const { center, radius, stroke, dash, gap } = ringGeometry(size);

  useEffect(() => {
    rotation.set(
      withRepeat(
        withTiming(360, { duration: LoopMotion.spinner, easing: Easing.linear, reduceMotion: ReduceMotion.Never }),
        -1,
        false,
        undefined,
        ReduceMotion.Never,
      ),
    );
    return () => cancelAnimation(rotation);
  }, [rotation]);

  const animated = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));

  return (
    <Animated.View style={[{ width: size, height: size }, animated]}>
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={radius} fill="none" stroke={color} strokeWidth={stroke} opacity={RUNNING_RING.trackOpacity} />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={[dash, gap]}
        />
      </Svg>
    </Animated.View>
  );
};

export default RunningRing;
