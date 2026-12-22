export type ThemeMode = "dark" | "light";

export interface ThemeHues {
  red: string;
  orange: string;
  yellow: string;
  green: string;
  cyan: string;
  blue: string;
  purple: string;
}

export interface ThemePalette extends ThemeHues {
  id: string;
  name: string;
  mode: ThemeMode;
  background: string;
  sunken: string;
  surface?: string;
  elevated?: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  terminal?: string;
  ansi: readonly [string, string, string, string, string, string, string, string, string, string, string, string, string, string, string, string];
}
