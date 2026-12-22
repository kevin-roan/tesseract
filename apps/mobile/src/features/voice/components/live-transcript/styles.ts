import { StyleSheet } from "react-native";

import { ShellSize, type Theme } from "@/theme";

export default function createStyles({ spacing }: Theme) {
  return StyleSheet.create({
    scroll: { flexGrow: 0, maxHeight: ShellSize.composerMaxHeight },
    content: { paddingHorizontal: spacing.xs, paddingVertical: spacing.xs },
  });
}
