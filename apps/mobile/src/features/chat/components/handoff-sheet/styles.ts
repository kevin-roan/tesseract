import { StyleSheet } from "react-native";

import type { Theme } from "@/theme";

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    content: { gap: spacing.base },
    explanation: { gap: spacing.sm },
  });

export default createStyles;
