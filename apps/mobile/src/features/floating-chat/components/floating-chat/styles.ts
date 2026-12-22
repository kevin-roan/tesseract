import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ colors }: Theme) {
  return StyleSheet.create({ window: { flex: 1, backgroundColor: colors.surfaceSunken } });
}
