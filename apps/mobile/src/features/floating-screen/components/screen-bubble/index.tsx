import { View, type ViewStyle } from "react-native";
import { GestureDetector, GestureHandlerRootView, type GestureType } from "react-native-gesture-handler";
import type { Icon } from "phosphor-react-native";
import Animated, { type AnimatedStyle } from "react-native-reanimated";

import Pressable from "@/components/ui/pressable";
import StatusDot from "@/components/ui/status-dot";
import type { DesktopBadge } from "@/features/remote-desktop/types";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { playHaptic } from "@/lib/haptics";
import { IconSize, Timings } from "@/theme";

import { BUBBLE_ACTIONS, BUBBLE_CLOSE_ACTION, FLOATING_SCREEN_COPY } from "../../utils/content";
import createStyles from "./styles";

export type ScreenBubbleProps = {
  name: string;
  icon: Icon;
  badge: DesktopBadge;
  /** The window is open in its place. */
  hidden: boolean;
  onPress: () => void;
  onClose: () => void;
  gesture: GestureType;
  style: AnimatedStyle<ViewStyle>;
};

const ScreenBubble = ({ name, icon: BubbleIcon, badge, hidden, onPress, onClose, gesture, style }: ScreenBubbleProps) => {
  const { theme, styles } = useThemeStyles(createStyles);

  return (
    <Animated.View
      style={[styles.bubble, style]}
      pointerEvents={hidden ? "none" : "box-none"}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
    >
      <GestureHandlerRootView style={styles.fill}>
        <GestureDetector gesture={gesture}>
          <View style={styles.fill} collapsable={false}>
            <Pressable
              haptic="tap"
              accessibilityRole="button"
              accessibilityLabel={FLOATING_SCREEN_COPY.named(name, badge.label)}
              accessibilityHint={FLOATING_SCREEN_COPY.bubbleHint}
              accessibilityActions={BUBBLE_ACTIONS}
              onAccessibilityAction={({ nativeEvent }) => {
                if (nativeEvent.actionName === BUBBLE_CLOSE_ACTION) onClose();
              }}
              delayLongPress={Timings.longPress}
              onLongPress={() => {
                playHaptic("warning");
                onClose();
              }}
              onPress={onPress}
              style={styles.press}
              testID="floating-screen-bubble"
            >
              <BubbleIcon size={IconSize.lg} weight="duotone" color={theme.colors.text} />
              <View style={styles.status}>
                <StatusDot tone={badge.tone} size="md" />
              </View>
            </Pressable>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Animated.View>
  );
};

export default ScreenBubble;
