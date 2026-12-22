import { memo, useMemo } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import { ControlHeight } from "@/theme";

import { barHeight, barOpacity, smoothLevels } from "../../utils/levels";
import { useWaveHeights } from "../../hooks/use-wave-heights";
import WaveBar from "../wave-bar";
import createStyles from "./styles";

export type LiveWaveformProps = {
  levels: number[];
  /** While live, bars glide to each new level in the accent color; otherwise they rest muted. */
  live?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
};

/** Microphone levels as a soft mirrored wave of rounded bars: the newest sound is on the right and older sound fades out to the left. */
const LiveWaveform = ({ levels, live = true, height = ControlHeight.sm, style }: LiveWaveformProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme, height), [theme, height]);
  const heights = useMemo(() => smoothLevels(levels).map((level) => barHeight(level, height)), [levels, height]);
  const wave = useWaveHeights(heights, live);

  return (
    <View
      style={[styles.wave, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      {heights.map((_, index) => (
        <WaveBar key={index} wave={wave} index={index} opacity={barOpacity(index, heights.length)} live={live} />
      ))}
    </View>
  );
};

export default memo(LiveWaveform);
