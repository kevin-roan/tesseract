import { Platform, StyleSheet } from "react-native";

import { TERMINAL_COLORS } from "../../utils/palette";

export const FONT_SIZE = 12;
export const LINE_HEIGHT = 16;
export const PADDING = 8;

/** A system monospace face: it has the box drawing glyphs terminal programs draw with. */
const FONT_FAMILY = Platform.select({ ios: "Menlo", default: "monospace" });

export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: TERMINAL_COLORS.background },
  fill: { flex: 1 },
  content: { padding: PADDING },
  text: {
    fontFamily: FONT_FAMILY,
    fontSize: FONT_SIZE,
    lineHeight: LINE_HEIGHT,
    color: TERMINAL_COLORS.foreground,
    padding: 0,
  },
  probe: { position: "absolute", opacity: 0, left: 0, top: 0 },
  latest: {
    position: "absolute",
    right: PADDING,
    bottom: PADDING,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: TERMINAL_COLORS.border,
    backgroundColor: TERMINAL_COLORS.chrome,
  },
  bar: { borderTopWidth: 1, borderTopColor: TERMINAL_COLORS.border, backgroundColor: TERMINAL_COLORS.chrome },
  keys: { gap: 6, paddingHorizontal: PADDING, paddingTop: PADDING },
  key: {
    minWidth: 40,
    height: 34,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: TERMINAL_COLORS.border,
  },
  keyText: { fontFamily: FONT_FAMILY, fontSize: 13, color: TERMINAL_COLORS.foreground },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 6, padding: PADDING },
  input: {
    flex: 1,
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: TERMINAL_COLORS.border,
    backgroundColor: TERMINAL_COLORS.background,
    color: TERMINAL_COLORS.foreground,
    fontFamily: FONT_FAMILY,
    fontSize: 14,
  },
});
