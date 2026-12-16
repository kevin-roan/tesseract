import { View, type ViewStyle } from "react-native";
import Animated, { type AnimatedStyle } from "react-native-reanimated";
import { CaretUpIcon, ChatsCircleIcon, CubeIcon, CropIcon, PaperclipIcon, StopIcon, TerminalIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import IconButton from "@/components/ui/icon-button";
import Text from "@/components/ui/text";
import { useLayoutMotion } from "@/hooks/use-layout-motion";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { IslandState } from "@/modules/tesseract-island";
import { IconSize, MaxFontSizeMultiplier } from "@/theme";

import type { IslandOpenTarget } from "../../hooks/use-island-host";
import { useIslandSummary } from "../../hooks/use-island-summary";
import { HEADLINE_MIN_FONT_SCALE, ISLAND_COPY } from "../../utils/constants";
import { tokensTodayLabel, type IslandItem } from "../../utils/format";
import IslandPager from "../island-pager";
import createStyles from "./styles";

export type IslandPanelProps = {
  state: IslandState;
  sharedCount: number;
  hasDraft: boolean;
  stopping: boolean;
  width: number;
  height: number;
  items: IslandItem[];
  focused: IslandItem | null;
  openTarget: IslandOpenTarget;
  onFocus: (id: string) => void;
  onOpen: () => void;
  onStop: () => void;
  onCapture: () => void;
  onAttach: () => void;
  onCollapse: () => void;
  style?: AnimatedStyle<ViewStyle>;
  testID?: string;
};

const IslandPanel = ({
  state,
  sharedCount,
  hasDraft,
  stopping,
  width,
  height,
  items,
  focused,
  openTarget,
  onFocus,
  onOpen,
  onStop,
  onCapture,
  onAttach,
  onCollapse,
  style,
  testID,
}: IslandPanelProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { colors } = theme;
  const motion = useLayoutMotion();
  const summary = useIslandSummary(state, sharedCount, hasDraft);
  const today = tokensTodayLabel(state.usage.todayTokens);
  const chat = openTarget === "chat";

  return (
    <Animated.View exiting={motion.fadeOut} style={[styles.panel, { width, height }, style]} testID={testID}>
      <View style={styles.top}>
        <Text variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.name}>
          {state.sandboxName}
        </Text>
        <Text
          variant="caption"
          color="textSecondary"
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
          accessibilityLabel={`${today} tokens`}
        >
          {today}
        </Text>
      </View>

      {items.length > 0 ? (
        <IslandPager items={items} focusedId={focused?.id ?? null} width={width} onFocus={onFocus} onOpen={onOpen} />
      ) : (
        <View style={styles.middle} accessible accessibilityLabel={summary.caption} accessibilityValue={{ text: summary.headline }}>
          <CubeIcon size={IconSize.lg} weight="duotone" color={colors.textSecondary} />
          <View style={styles.stat}>
            <Text
              variant="h2"
              tabular
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={HEADLINE_MIN_FONT_SCALE}
              maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
            >
              {summary.headline}
            </Text>
            <Text variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
              {summary.caption}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.actions}>
        <IconButton icon={CropIcon} label={ISLAND_COPY.capture} onPress={onCapture} />
        {sharedCount > 0 ? <IconButton icon={PaperclipIcon} label={ISLAND_COPY.attach(sharedCount)} badge onPress={onAttach} /> : null}
        <View style={styles.primary}>
          {openTarget ? (
            <Button
              icon={chat ? ChatsCircleIcon : TerminalIcon}
              label={chat ? ISLAND_COPY.openChat : ISLAND_COPY.openTerminal}
              onPress={onOpen}
              stretch
            />
          ) : null}
        </View>
        {focused ? (
          <IconButton icon={StopIcon} label={ISLAND_COPY.stop(focused.title)} color="danger" loading={stopping} onPress={onStop} />
        ) : (
          <IconButton icon={CaretUpIcon} label={ISLAND_COPY.collapse} onPress={onCollapse} />
        )}
      </View>
    </Animated.View>
  );
};

export default IslandPanel;
