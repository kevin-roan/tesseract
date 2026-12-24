/** The colors of the controller's terminal page, so both views look alike. */
export const TERMINAL_COLORS = {
  background: "#0b0e14",
  foreground: "#d6deeb",
  cursor: "#82aaff",
  selection: "#82aaff",
  chrome: "#141925",
  border: "#232b3d",
  muted: "#8a96ad",
} as const;

const ANSI = [
  "#1d2433", "#ef5350", "#9ccc65", "#ffcb6b", "#82aaff", "#c792ea", "#7fdbca", "#d6deeb",
  "#5f6b85", "#ff6e6e", "#c3e88d", "#ffe08a", "#a6c8ff", "#e0b0ff", "#a3f7ea", "#ffffff",
];

const CUBE = [0, 95, 135, 175, 215, 255];

export function rgbColor(value: number): string {
  return `#${value.toString(16).padStart(6, "0")}`;
}

export function paletteColor(index: number): string {
  if (index < 16) return ANSI[index] ?? TERMINAL_COLORS.foreground;
  if (index < 232) {
    const cube = index - 16;
    const [r, g, b] = [Math.floor(cube / 36), Math.floor(cube / 6) % 6, cube % 6].map((step) => CUBE[step] ?? 0);
    return rgbColor(((r ?? 0) << 16) | ((g ?? 0) << 8) | (b ?? 0));
  }
  const gray = 8 + (index - 232) * 10;
  return rgbColor((gray << 16) | (gray << 8) | gray);
}
