import { useEffect, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { BANNER_TIMING } from "./motion";
import { BannerSpaceContext, useBannerSpace, useBannerSpaceValue } from "./use-banner-space";

type BannerSpaceProps = { children: ReactNode };

const createStyles = ({ colors }: Theme) => StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background } });

/** Holds the banners and the screen that makes room for them. */
export const BannerSpaceProvider = ({ children }: BannerSpaceProps) => (
  <BannerSpaceContext.Provider value={useBannerSpaceValue()}>{children}</BannerSpaceContext.Provider>
);

/** The screen area: shrinks from the top while a banner is visible and takes the full height back after. */
export const BannerSpaceView = ({ children }: BannerSpaceProps) => {
  const { styles } = useThemeStyles(createStyles);
  const space = useBannerSpace();
  const padding = useSharedValue(space);

  useEffect(() => {
    padding.set(withTiming(space, BANNER_TIMING));
  }, [space, padding]);

  const paddingStyle = useAnimatedStyle(() => ({ paddingTop: padding.value }));

  return (
    <Animated.View style={[styles.root, paddingStyle]} testID="banner-space">
      {children}
    </Animated.View>
  );
};
