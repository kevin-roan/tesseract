import { View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import Text from "../text";
import createStyles from "./styles";
import { useSlider, type SliderOptions } from "./use-slider";

export type SliderProps = SliderOptions & {
  label: string;
  /** Shown beside the label and read out, e.g. "1.25×". */
  format?: (value: number) => string;
};

const Slider = ({ label, format = String, testID, ...options }: SliderProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { shown, gesture, onLayout, thumbStyle, fillStyle, onAccessibilityAction } = useSlider({ ...options, testID });
  return (
    <View>
      <View style={styles.labels} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="bodySmall" style={styles.label}>
          {label}
        </Text>
        <Text variant="bodySmall" color="textSecondary" tabular testID={testID ? `${testID}-value` : undefined}>
          {format(shown)}
        </Text>
      </View>
      <GestureDetector gesture={gesture}>
        <View
          collapsable={false}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: format(shown) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={onAccessibilityAction}
          onLayout={onLayout}
          style={styles.control}
          testID={testID}
        >
          <View style={styles.track}>
            <Animated.View style={[styles.fill, fillStyle]} />
          </View>
          <Animated.View style={[styles.thumb, thumbStyle]} />
        </View>
      </GestureDetector>
    </View>
  );
};

export default Slider;
