import { View, type ViewStyle } from "react-native";
import { GestureDetector, GestureHandlerRootView, type GestureType } from "react-native-gesture-handler";
import { ChatsCircleIcon, CubeIcon } from "phosphor-react-native";
import Animated, { type AnimatedStyle } from "react-native-reanimated";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { IslandState } from "@/modules/tesseract-island";
import { IconSize, MaxFontSizeMultiplier } from "@/theme";

import { useIslandSummary } from "../../hooks/use-island-summary";
import { ISLAND_COPY } from "../../utils/constants";
import createStyles from "./styles";

export type IslandCapsuleProps = {
  state: IslandState;
  sharedCount: number;
  hasDraft: boolean;
  title: string;
  expanded: boolean;
  onPress: () => void;
  gesture: GestureType;
  style?: AnimatedStyle<ViewStyle>;
  testID?: string;
};

const IslandCapsule = ({ state, sharedCount, hasDraft, title, expanded, onPress, gesture, style, testID }: IslandCapsuleProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { colors } = theme;
  const { value, live } = useIslandSummary(state, sharedCount, hasDraft);

  const IconComponent = live ? CubeIcon : ChatsCircleIcon;

  return (
    <Animated.View
      style={[styles.capsule, style]}
      pointerEvents={expanded ? "none" : "box-none"}
      accessibilityElementsHidden={expanded}
      importantForAccessibility={expanded ? "no-hide-descendants" : "auto"}
    >
      <GestureHandlerRootView style={styles.fill}>
      <GestureDetector gesture={gesture}>
        <View style={styles.fill} collapsable={false}>
          <Pressable
            haptic="tap"
            accessibilityRole="button"
            accessibilityLabel={live ? `${title}, ${value}` : title}
            accessibilityHint={ISLAND_COPY.hint}
            accessibilityState={{ expanded }}
            onPress={onPress}
            style={styles.press}
            testID={testID}
          >
            <IconComponent size={IconSize.md} weight={live ? "fill" : "duotone"} color={colors[live ? "accentStrong" : "textSecondary"]} />
            <Text variant="label" numberOfLines={1} tabular maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.value}>
              {value}
            </Text>
          </Pressable>
        </View>
      </GestureDetector>
      </GestureHandlerRootView>
    </Animated.View>
  );
};

export default IslandCapsule;
