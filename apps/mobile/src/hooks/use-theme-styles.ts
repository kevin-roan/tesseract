import { useMemo } from "react";

import { useAppTheme } from "@/hooks/use-app-theme";
import type { Theme } from "@/theme";

/** The theme plus the stylesheet `create` builds from it, rebuilt only when the theme changes. */
export function useThemeStyles<T>(create: (theme: Theme) => T): { theme: Theme; styles: T } {
  const theme = useAppTheme();
  const styles = useMemo(() => create(theme), [create, theme]);
  return { theme, styles };
}
