import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: "#000" },
    image: { flex: 1 },
    close: { position: "absolute", top: spacing.xl * 2, right: spacing.base },
  });
}
