import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { HitSlop, ZIndex, type Theme } from "@/theme";

import Pressable from "../pressable";
import { BANNER_ACTION_SURFACE, BANNER_TEXT, type BannerColor } from "./colors";
import { bannerEntering, bannerExiting } from "./motion";
import { useBannerLayout } from "./use-banner-space";

export { BannerSpaceProvider, BannerSpaceView } from "./banner-space";
export { BANNER_COLORS, type BannerColor } from "./colors";

export type BannerProps = {
  message: string;
  color: BannerColor;
  actionLabel?: string;
  onAction?: () => void;
  /** A small spinner before the message, for work in progress. */
  loading?: boolean;
  testID?: string;
  /** Stacking above other banners. */
  elevation?: number;
};

const createStyles = ({ spacing, text }: Theme) =>
  StyleSheet.create({
    bar: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", paddingHorizontal: spacing.base, paddingBottom: 10 },
    row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
    message: { ...text.body, fontSize: 13, lineHeight: 18, color: BANNER_TEXT, flexShrink: 1, textAlign: "center" },
    action: { paddingHorizontal: 24, paddingVertical: 5, borderRadius: 6, backgroundColor: BANNER_ACTION_SURFACE },
    actionLabel: { ...text.bodySmall, fontSize: 11, lineHeight: 14, color: BANNER_TEXT },
  });

/** A full-width colored bar under the status bar: a centered message and, optionally, one small button. */
const Banner = ({ message, color, actionLabel, onAction, loading = false, testID, elevation = 0 }: BannerProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { top } = useSafeAreaInsets();
  const onLayout = useBannerLayout();

  return (
    <Animated.View
      entering={bannerEntering}
      exiting={bannerExiting}
      onLayout={onLayout}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.bar, { backgroundColor: color, paddingTop: top + 6, zIndex: ZIndex.toast + elevation }]}
      testID={testID}
    >
      <View style={styles.row}>
        {loading ? <ActivityIndicator size="small" color={BANNER_TEXT} accessibilityLabel="Loading" testID="banner-spinner" /> : null}
        <Text style={styles.message} numberOfLines={2}>
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} hitSlop={HitSlop.lg} onPress={onAction} style={styles.action}>
            <Text style={styles.actionLabel}>{actionLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
};

export default Banner;
