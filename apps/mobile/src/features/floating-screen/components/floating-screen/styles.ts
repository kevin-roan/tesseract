import { StyleSheet } from "react-native";

import { ZIndex } from "@/theme";

export default StyleSheet.create({
  layer: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: ZIndex.overlay },
  concealed: { opacity: 0 },
});
