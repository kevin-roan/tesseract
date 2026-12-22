import { memo } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useBarHeight, type WaveHeights } from "../../hooks/use-wave-heights";
import createStyles from "./styles";

export type WaveBarProps = {
  wave: WaveHeights;
  index: number;
  opacity: number;
  live: boolean;
};

const WaveBar = ({ wave, index, opacity, live }: WaveBarProps) => {
  const { styles } = useThemeStyles(createStyles);
  const heightStyle = useBarHeight(wave, index);

  return (
    <View style={[styles.column, { opacity }]}>
      <Animated.View style={[styles.bar, live && styles.live, heightStyle]} />
    </View>
  );
};

export default memo(WaveBar);
