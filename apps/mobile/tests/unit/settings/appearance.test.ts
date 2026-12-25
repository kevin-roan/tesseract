import { Appearance } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import { DEFAULT_THEME, THEME_IDS, themeById, themeLayers } from "@tesseract/protocol/themes";

import { useAppScheme } from "@/features/settings/hooks/use-app-scheme";
import { useSettingsStore } from "@/features/settings/store/settings-store";
import { DEFAULT_THEME_CHOICE, isAppearancePreference, nativeScheme, resolveMode } from "@/features/settings/utils/appearance";
import { DEFAULT_APPEARANCE, SETTINGS_STORE_NAME } from "@/features/settings/utils/constants";
import { colorsFor, createTheme } from "@/theme";

import { __reset as resetKvStore, __seed as seedKvStore } from "../../mocks/expo-sqlite-kv-store";

beforeEach(() => {
  resetKvStore();
  useSettingsStore.setState({ appearance: DEFAULT_APPEARANCE, ...DEFAULT_THEME_CHOICE });
});

describe("appearance", () => {
  it("resolves the preference against the device setting", () => {
    expect(resolveMode("system", "light")).toBe("light");
    expect(resolveMode("system", "dark")).toBe("dark");
    expect(resolveMode("system", null)).toBe("dark");
    expect(resolveMode("light", "dark")).toBe("light");
    expect(resolveMode("dark", "light")).toBe("dark");
    expect(nativeScheme("system")).toBe("unspecified");
    expect(nativeScheme("light")).toBe("light");
    expect(isAppearancePreference("light")).toBe(true);
    expect(isAppearancePreference("sepia")).toBe(false);
  });

  it("keeps dark as the default and restores a saved choice, ignoring bad values", async () => {
    expect(DEFAULT_APPEARANCE).toBe("dark");
    seedKvStore(SETTINGS_STORE_NAME, JSON.stringify({ state: { appearance: "light" }, version: 1 }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().appearance).toBe("light");

    seedKvStore(SETTINGS_STORE_NAME, JSON.stringify({ state: { appearance: "sepia" }, version: 1 }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState().appearance).toBe("light");
  });

  it("drives the app scheme and the native color scheme from the setting", async () => {
    const setColorScheme = jest.spyOn(Appearance, "setColorScheme");
    const { result } = await renderHook(() => useAppScheme());
    expect(result.current).toBe(DEFAULT_THEME.dark);
    expect(setColorScheme).toHaveBeenLastCalledWith("dark");

    await act(() => useSettingsStore.getState().setAppearance("light"));
    expect(result.current).toBe(DEFAULT_THEME.light);
    expect(setColorScheme).toHaveBeenLastCalledWith("light");

    await act(() => useSettingsStore.getState().setAppearance("system"));
    expect(setColorScheme).toHaveBeenLastCalledWith("unspecified");
    setColorScheme.mockRestore();
  });
});

describe("themes", () => {
  it("draws the picked theme for the mode and shows it right away", async () => {
    const { result } = await renderHook(() => useAppScheme());
    await act(() => useSettingsStore.getState().setTheme("gruvbox-dark"));
    expect(result.current).toBe("gruvbox-dark");

    await act(() => useSettingsStore.getState().setTheme("github-light"));
    expect(result.current).toBe("github-light");
    expect(useSettingsStore.getState()).toMatchObject({ appearance: "light", darkTheme: "gruvbox-dark", lightTheme: "github-light" });

    await act(() => useSettingsStore.getState().setAppearance("dark"));
    expect(result.current).toBe("gruvbox-dark");
  });

  it("keeps following the device when a theme is picked in system mode", () => {
    useSettingsStore.setState({ appearance: "system" });
    useSettingsStore.getState().setTheme("nord-light");
    expect(useSettingsStore.getState()).toMatchObject({ appearance: "system", lightTheme: "nord-light" });
  });

  it("restores saved themes and replaces unknown or wrong-mode ones with the default", async () => {
    seedKvStore(SETTINGS_STORE_NAME, JSON.stringify({ state: { darkTheme: "nord", lightTheme: "dracula" }, version: 1 }));
    await useSettingsStore.persist.rehydrate();
    expect(useSettingsStore.getState()).toMatchObject({ darkTheme: "nord", lightTheme: DEFAULT_THEME.light });
  });

  it.each(THEME_IDS)("draws %s in the desktop app's colors", (scheme) => {
    const palette = themeById(scheme);
    const theme = createTheme({ scheme, width: 390, height: 844 });
    expect(theme.mode).toBe(palette.mode);
    expect(theme.keyboardAppearance).toBe(palette.mode);
    expect(theme.colors).toMatchObject({ background: palette.background, surface: themeLayers(palette).surface, text: palette.text, accent: palette.accent });
    expect(Object.values(colorsFor(scheme)).every((color) => typeof color === "string" && color.length > 0)).toBe(true);
    expect(theme.colors.shimmer).toMatch(/^#[0-9A-F]{8}$/i);
  });
});
