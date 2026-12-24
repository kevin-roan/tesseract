import { StyleSheet } from "react-native";

import { MinTouchTarget, type Theme } from "@/theme";

import { SliderSize } from "./utils";

export default function createStyles({ colors, spacing, radius }: Theme) {
  return StyleSheet.create({
    labels: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
    label: { flexShrink: 1 },
    control: { height: MinTouchTarget, justifyContent: "center" },
    track: { height: SliderSize.track, borderRadius: radius.full, backgroundColor: colors.backgroundSelected, overflow: "hidden" },
    fill: { height: SliderSize.track, backgroundColor: colors.accent },
    thumb: {
      position: "absolute",
      left: 0,
      width: SliderSize.thumb,
      height: SliderSize.thumb,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
  });
}
