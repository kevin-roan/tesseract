import { useLayoutEffect, useSyncExternalStore } from "react";
import type { AppSettings } from "../../shared/contracts/app";
import type { Appearance } from "../../shared/runtime";
import { fontTokens } from "../../shared/fonts";
import { activeThemeId, themeById, themeStylesheet, type ThemeId } from "../../shared/themes";
import { runtime } from "./runtime";
import { useLoadedSettings, useSettings } from "./settings";

const DARK_QUERY = "(prefers-color-scheme: dark)";
const STYLE_ID = "tesseract-theme";

function subscribeSystem(callback: () => void): () => void {
  const query = globalThis.matchMedia?.(DARK_QUERY);
  query?.addEventListener("change", callback);
  return () => query?.removeEventListener("change", callback);
}

const systemDark = () => globalThis.matchMedia?.(DARK_QUERY).matches ?? true;

export function useScheme(): ThemeId {
  const settings = useLoadedSettings();
  const dark = useSyncExternalStore(subscribeSystem, systemDark, () => true);
  if (!settings) return runtime.theme;
  const appearance = runtime.appearanceOverride ?? settings.appearance;
  return activeThemeId(settings, appearance === "system" ? dark : appearance === "dark");
}

function themeStyleElement(): HTMLStyleElement {
  const existing = document.getElementById(STYLE_ID);
  if (existing instanceof HTMLStyleElement) return existing;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  document.head.append(style);
  return style;
}

export function useApplyScheme(): ThemeId {
  const scheme = useScheme();
  useLayoutEffect(() => {
    const root = document.documentElement;
    const theme = themeById(scheme);
    themeStyleElement().textContent = themeStylesheet(theme);
    root.dataset.scheme = scheme;
    root.dataset.mode = theme.mode;
    root.dataset.platform = runtime.platform;
    root.dataset.window = runtime.windowKind;
    if (runtime.reducedMotion) root.dataset.reducedMotion = "true";
  }, [scheme]);
  return scheme;
}

export function useApplyFonts(): void {
  const { interfaceFont, codeFont } = useSettings();
  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const [token, value] of Object.entries(fontTokens(interfaceFont, codeFont))) root.style.setProperty(token, value);
    root.dataset.interfaceFont = interfaceFont;
    root.dataset.codeFont = codeFont;
  }, [interfaceFont, codeFont]);
}

export function themePatch(id: ThemeId, appearance: Appearance): Partial<AppSettings> {
  const { mode } = themeById(id);
  const patch: Partial<AppSettings> = mode === "dark" ? { darkTheme: id } : { lightTheme: id };
  return appearance !== "system" && appearance !== mode ? { ...patch, appearance: mode } : patch;
}
