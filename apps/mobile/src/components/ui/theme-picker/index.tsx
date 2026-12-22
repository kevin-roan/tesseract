import { View } from "react-native";
import type { ThemeId, ThemePalette } from "@tesseract/protocol/themes";

import { useThemeStyles } from "@/hooks/use-theme-styles";

import createStyles from "./styles";
import ThemeCard from "./theme-card";

export type ThemePickerProps = {
  themes: readonly ThemePalette[];
  value: ThemeId;
  onSelect: (id: ThemeId) => void;
  label: string;
  testID?: string;
};

const ThemePicker = ({ themes, value, onSelect, label, testID }: ThemePickerProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {themes.map((theme) => (
        <View key={theme.id} style={styles.cell}>
          <ThemeCard palette={theme} selected={theme.id === value} onSelect={onSelect} testID={testID ? `${testID}-${theme.id}` : undefined} />
        </View>
      ))}
    </View>
  );
};

export default ThemePicker;
