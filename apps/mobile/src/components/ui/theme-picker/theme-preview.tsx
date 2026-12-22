import { useMemo } from "react";
import { View } from "react-native";
import type { ThemePalette } from "@tesseract/protocol/themes";

import { createPreviewStyles, previewHues } from "./preview-styles";

export type ThemePreviewProps = { palette: ThemePalette };

/** A small mock of the app drawn in the theme's own colors, like the desktop picker. */
const ThemePreview = ({ palette }: ThemePreviewProps) => {
  const styles = useMemo(() => createPreviewStyles(palette), [palette]);
  return (
    <View style={styles.preview} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.sidebar}>
        <View style={[styles.sideLine, styles.sideLineActive]} />
        <View style={styles.sideLine} />
        <View style={styles.sideLine} />
      </View>
      <View style={styles.main}>
        <View style={styles.titleLine} />
        <View style={styles.bodyLine} />
        <View style={styles.panel}>
          <View style={styles.pill} />
          <View style={[styles.bodyLine, styles.bodyLineShort]} />
        </View>
        <View style={styles.hues}>
          {previewHues(palette).map((hue, index) => (
            <View key={index} style={[styles.hue, { backgroundColor: hue }]} />
          ))}
        </View>
      </View>
    </View>
  );
};

export default ThemePreview;
