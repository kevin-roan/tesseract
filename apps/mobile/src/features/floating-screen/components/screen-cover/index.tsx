import { View } from "react-native";

import Button from "@/components/ui/button";
import Spinner from "@/components/ui/spinner";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { MaxFontSizeMultiplier } from "@/theme";

import type { ScreenCover as Cover } from "../../types";
import { FLOATING_SCREEN_COPY } from "../../utils/content";
import createStyles from "./styles";

export type ScreenCoverProps = { cover: Cover; onReconnect: () => void };

/** Hides the picture while it loads or once its session stopped, small enough for the smallest window. */
const ScreenCover = ({ cover, onReconnect }: ScreenCoverProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.cover} accessibilityLiveRegion="polite" testID="floating-screen-cover">
      {cover.kind === "loading" ? (
        <Spinner />
      ) : (
        <>
          <Text variant="caption" color="textSecondary" numberOfLines={2} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.message}>
            {cover.message}
          </Text>
          <View>
            <Button label={FLOATING_SCREEN_COPY.reconnect} size="sm" variant="secondary" onPress={onReconnect} testID="floating-screen-reconnect" />
          </View>
        </>
      )}
    </View>
  );
};

export default ScreenCover;
