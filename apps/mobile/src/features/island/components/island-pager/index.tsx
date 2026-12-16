import { ScrollView, View } from "react-native";
import { CubeIcon } from "phosphor-react-native";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize, MaxFontSizeMultiplier } from "@/theme";

import { useIslandPager } from "../../hooks/use-island-pager";
import { useNow } from "../../hooks/use-now";
import { HEADLINE_MIN_FONT_SCALE, ISLAND_COPY } from "../../utils/constants";
import { itemHeadline, type IslandItem } from "../../utils/format";
import createStyles from "./styles";

export type IslandPagerProps = {
  items: IslandItem[];
  focusedId: string | null;
  width: number;
  onFocus: (id: string) => void;
  onOpen: () => void;
};

const IslandPager = ({ items, focusedId, width, onFocus, onOpen }: IslandPagerProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { colors } = theme;
  const { ref: pagerRef, index: pageIndex, offset, settle } = useIslandPager(items, focusedId, onFocus, width);
  const now = useNow(items.some((item) => item.startedAt !== null));
  const several = items.length > 1;

  return (
    <View style={styles.container}>
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        bounces={several}
        scrollEnabled={several}
        showsHorizontalScrollIndicator={false}
        contentOffset={offset}
        onMomentumScrollEnd={settle}
        style={styles.scroller}
        testID="island-pager"
      >
        {items.map((item) => {
          const headline = itemHeadline(item, now);
          return (
            <Pressable
              key={item.id}
              haptic="tap"
              accessibilityRole="button"
              accessibilityLabel={item.caption}
              accessibilityValue={{ text: headline }}
              accessibilityHint={item.kind === "run" ? ISLAND_COPY.chatHint : undefined}
              onPress={onOpen}
              style={[styles.page, { width }]}
              testID={`island-page-${item.id}`}
            >
              <CubeIcon size={IconSize.lg} weight="fill" color={colors.accentStrong} />
              <View style={styles.stat}>
                <Text
                  variant="h2"
                  tabular
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={HEADLINE_MIN_FONT_SCALE}
                  maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
                >
                  {headline}
                </Text>
                <Text variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
                  {item.caption}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {several ? (
        <View
          style={styles.dots}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={ISLAND_COPY.page(pageIndex + 1, items.length)}
          accessibilityHint={ISLAND_COPY.swipeHint}
        >
          {items.map((item, position) => (
            <View key={item.id} style={[styles.dot, position === pageIndex && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
};

export default IslandPager;
