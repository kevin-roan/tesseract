import { StyleSheet } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";

import { Palette, ZIndex, type Theme } from "@/theme";

export default function createStyles(theme: Theme, safeArea: EdgeInsets) {
  const edge = theme.spacing.sm;

  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    surface: {
      flex: 1,
    },
    immersive: {
      paddingTop: safeArea.top,
      paddingBottom: safeArea.bottom,
      paddingLeft: safeArea.left,
      paddingRight: safeArea.right,
      backgroundColor: Palette.black,
    },
    bar: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      paddingTop: safeArea.top,
      paddingLeft: safeArea.left,
      paddingRight: safeArea.right,
      backgroundColor: theme.colors.background,
      zIndex: ZIndex.header,
    },
    floating: {
      position: "absolute",
      flexDirection: "row",
      gap: theme.spacing.xs,
      top: safeArea.top + edge,
      right: safeArea.right + edge,
      zIndex: ZIndex.header,
    },
  });
}
