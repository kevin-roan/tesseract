import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", paddingRight: spacing.xs },
    main: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.base },
    details: { gap: spacing.md, paddingHorizontal: spacing.base, paddingBottom: spacing.base },
    titles: { flex: 1, minWidth: 0 },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  });
}
