import { memo } from "react";
import { View } from "react-native";
import type { ThemeId, ThemePalette } from "@tesseract/protocol/themes";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { MaxFontSizeMultiplier } from "@/theme";

import Pressable from "../pressable";
import SelectionMark from "../selection-mark";
import Text from "../text";
import createStyles from "./styles";
import ThemePreview from "./theme-preview";

export type ThemeCardProps = {
  palette: ThemePalette;
  selected: boolean;
  onSelect: (id: ThemeId) => void;
  testID?: string;
};

const ThemeCard = ({ palette, selected, onSelect, testID }: ThemeCardProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={palette.name}
      accessibilityState={{ checked: selected }}
      feedback="card"
      haptic={selected ? false : "selection"}
      onPress={() => onSelect(palette.id as ThemeId)}
      style={[styles.card, selected && styles.selected]}
      testID={testID}
    >
      <ThemePreview palette={palette} />
      <View style={styles.footer}>
        <SelectionMark selected={selected} />
        <Text variant="label" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.name}>
          {palette.name}
        </Text>
      </View>
    </Pressable>
  );
};

export default memo(ThemeCard);
