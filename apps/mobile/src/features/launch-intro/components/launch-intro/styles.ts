import { StyleSheet } from "react-native";

import { Palette, ZIndex } from "@/theme";

export default StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: ZIndex.splash, backgroundColor: Palette.black },
  fill: { flex: 1 },
});
