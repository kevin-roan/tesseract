import { Pressable } from "react-native";
import { Canvas, Picture } from "@shopify/react-native-skia";
import { StatusBar } from "expo-status-bar";
import Animated from "react-native-reanimated";

import { useLaunchIntro } from "../../hooks/use-launch-intro";
import styles from "./styles";

/** Embers gather into the wordmark over the app while its first screen loads underneath. */
const LaunchIntro = () => {
  const { visible, picture, style, skip } = useLaunchIntro();

  if (!visible) return null;

  return (
    <Animated.View
      testID="launch-intro"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.overlay, style]}
    >
      <StatusBar style="light" />
      <Pressable testID="launch-intro-skip" style={styles.fill} onPress={skip}>
        <Canvas style={styles.fill}>
          <Picture picture={picture} />
        </Canvas>
      </Pressable>
    </Animated.View>
  );
};

export default LaunchIntro;
