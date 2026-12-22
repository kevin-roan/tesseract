import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

import { SCREEN_HEADER_HEIGHT } from "../../utils/constants";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    header: { height: SCREEN_HEADER_HEIGHT, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.md, paddingRight: spacing.xs },
    title: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.xs + spacing.xxs },
    name: { flexShrink: 1 },
  });
}
