import type { VimMode } from "./types";

export const VIM_MODE_LABELS: Record<VimMode, string> = {
  insert: "INSERT",
  normal: "NORMAL",
  visual: "VISUAL",
  "visual-line": "V-LINE",
  replace: "REPLACE",
};
