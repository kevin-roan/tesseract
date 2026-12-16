import { StyleSheet } from "react-native";

import { DotSize, type Theme } from "@/theme";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    container: { marginHorizontal: -spacing.base, gap: spacing.sm },
    scroller: { flexGrow: 0 },
    page: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.base },
    stat: { flex: 1 },
    dots: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.xs, height: spacing.sm },
    dot: { width: DotSize.sm, height: DotSize.sm, borderRadius: radius.full, backgroundColor: colors.borderStrong },
    dotActive: { backgroundColor: colors.text },
  });
}
