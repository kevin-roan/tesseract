import Animated from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useRecordingPulse } from "../../hooks/use-recording-pulse";
import createStyles from "./styles";

const RecordingDot = () => {
  const { styles } = useThemeStyles(createStyles);
  const pulse = useRecordingPulse();

  return <Animated.View style={[styles.dot, pulse]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
};

export default RecordingDot;
