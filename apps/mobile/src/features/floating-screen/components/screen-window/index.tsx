import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { GestureDetector, GestureHandlerRootView, type GestureType } from "react-native-gesture-handler";
import Animated, { type AnimatedStyle } from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import { FLOATING_SCREEN_COPY, FLOATING_SCREEN_ICONS } from "../../utils/content";
import createStyles from "./styles";

export type ScreenWindowProps = {
  /** Hidden windows stay mounted, so the session and its approval survive. */
  shown: boolean;
  header: ReactNode;
  children: ReactNode;
  drag: GestureType;
  resize: GestureType;
  style: AnimatedStyle<ViewStyle>;
};

const ScreenWindow = ({ shown, header, children, drag, resize, style }: ScreenWindowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const ResizeIcon = FLOATING_SCREEN_ICONS.resize;

  return (
    <Animated.View
      style={[styles.window, style]}
      pointerEvents={shown ? "auto" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      testID="floating-screen"
    >
      <GestureHandlerRootView style={styles.clip}>
        <GestureDetector gesture={drag}>
          <View collapsable={false}>{header}</View>
        </GestureDetector>
        <View style={styles.picture}>{children}</View>
        <GestureDetector gesture={resize}>
          <View style={styles.resize} collapsable={false} accessible accessibilityLabel={FLOATING_SCREEN_COPY.resize}>
            <ResizeIcon size={IconSize.xs} color={theme.colors.textSecondary} />
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Animated.View>
  );
};

export default ScreenWindow;
