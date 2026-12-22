import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

import { WINDOW_RESIZE_HANDLE } from "../../utils/constants";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    view: { flex: 1 },
    scroll: { flex: 1 },
    list: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
    heading: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
    cards: { gap: spacing.sm },
    composer: { paddingHorizontal: spacing.md, paddingBottom: WINDOW_RESIZE_HANDLE },
  });
}
