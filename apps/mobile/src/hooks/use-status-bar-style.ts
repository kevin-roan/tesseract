import { useEffect } from "react";
import { AppState } from "react-native";
import { setStatusBarStyle, type StatusBarStyle } from "expo-status-bar";

import { useAppTheme } from "@/hooks/use-app-theme";

export const statusBarStyleFor = (mode: "light" | "dark"): StatusBarStyle => (mode === "light" ? "dark" : "light");

/**
 * Light icons on the dark theme, dark on the light one. Applied again whenever the app becomes active: opening it from
 * the Dynamic Island, a Live Activity, a notification or the share sheet can leave iOS on its default dark icons.
 */
export function useStatusBarStyle(): StatusBarStyle {
  const { mode } = useAppTheme();
  const style = statusBarStyleFor(mode);

  useEffect(() => {
    setStatusBarStyle(style);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setStatusBarStyle(style);
    });
    return () => subscription.remove();
  }, [style]);

  return style;
}
