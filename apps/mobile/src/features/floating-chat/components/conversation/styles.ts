import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

import { WINDOW_RESIZE_HANDLE } from "../../utils/constants";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    body: { flex: 1 },
    footer: { flexShrink: 1, paddingHorizontal: spacing.md, paddingBottom: WINDOW_RESIZE_HANDLE, paddingTop: spacing.xs },
  });
}
