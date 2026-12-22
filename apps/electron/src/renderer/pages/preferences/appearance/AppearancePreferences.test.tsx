import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { renderRoutes } from "../../../test/render";
import AppearancePreferences from "./AppearancePreferences";

const restores: (() => void)[] = [];
afterEach(() => restores.splice(0).forEach((restore) => restore()));

describe("AppearancePreferences", () => {
  it.each([
    { group: "Interface font", font: "Inter", patch: { interfaceFont: "inter" } },
    { group: "Coding font", font: "JetBrains Mono", patch: { codeFont: "jetbrains-mono" } },
  ])("saves the $group", async ({ group, font, patch }) => {
    const updateSettings = vi.fn((change: object) => ({ ...DEFAULT_SETTINGS, ...change }));
    restores.push(overrideIpcFixtures({ app: { settings: () => DEFAULT_SETTINGS, updateSettings } }));
    renderRoutes([{ path: "*", element: <AppearancePreferences /> }], "/overview?preferences=appearance");
    const picker = within(await screen.findByRole("radiogroup", { name: group }));
    fireEvent.click(picker.getByRole("radio", { name: font }));
    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    expect(updateSettings.mock.calls[0]?.[0]).toEqual(patch);
    await waitFor(() => expect(picker.getByRole("radio", { name: font }).getAttribute("aria-checked")).toBe("true"));
  });
});
