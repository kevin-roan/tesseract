import { fireEvent, render, screen } from "@testing-library/react-native";
import { DEFAULT_THEME, THEMES } from "@tesseract/protocol/themes";

import AppearanceScreen from "@/app/settings/appearance";
import { useSettingsStore } from "@/features/settings/store/settings-store";
import { DEFAULT_THEME_CHOICE } from "@/features/settings/utils/appearance";

const mockBack = jest.fn();
jest.mock("@/features/sandbox/hooks/use-sandbox-navigation", () => ({ useSandboxNavigation: () => ({ back: mockBack }) }));

beforeEach(() => useSettingsStore.setState({ appearance: "dark", ...DEFAULT_THEME_CHOICE }));

describe("AppearanceScreen", () => {
  it("lists every theme and selects one", async () => {
    await render(<AppearanceScreen />);
    for (const { id, name } of THEMES) expect(screen.getByTestId(`theme-${id}`)).toHaveProp("accessibilityLabel", name);
    expect(screen.getByTestId(`theme-${DEFAULT_THEME.dark}`)).toBeChecked();

    await fireEvent.press(screen.getByTestId("theme-dracula"));
    expect(useSettingsStore.getState().darkTheme).toBe("dracula");
    expect(screen.getByTestId("theme-dracula")).toBeChecked();
    expect(screen.getByTestId(`theme-${DEFAULT_THEME.dark}`)).not.toBeChecked();
  });

  it("switches the mode and goes back", async () => {
    await render(<AppearanceScreen />);
    await fireEvent.press(screen.getByTestId("appearance-mode-system"));
    expect(useSettingsStore.getState().appearance).toBe("system");
    await fireEvent.press(screen.getByLabelText("Back"));
    expect(mockBack).toHaveBeenCalled();
  });
});
