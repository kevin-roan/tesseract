import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({
    fill: { flex: 1 },
    content: { paddingHorizontal: gutter, paddingVertical: spacing.md },
    notice: { marginBottom: spacing.md },
  });

export default createStyles;
