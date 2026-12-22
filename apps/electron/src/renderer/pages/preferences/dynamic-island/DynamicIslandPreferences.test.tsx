import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { renderRoutes } from "../../../test/render";
import DynamicIslandPreferences from "./DynamicIslandPreferences";

const restores: (() => void)[] = [];
afterEach(() => restores.splice(0).forEach((restore) => restore()));

describe("DynamicIslandPreferences", () => {
  it("saves a key only when its name and the team id are right", async () => {
    const updateSettings = vi.fn((patch: object) => ({ ...DEFAULT_SETTINGS, ...patch }));
    restores.push(overrideIpcFixtures({ app: { settings: () => DEFAULT_SETTINGS, updateSettings } }));
    renderRoutes([{ path: "*", element: <DynamicIslandPreferences /> }], "/overview?preferences=dynamic-island");
    const key = await screen.findByRole("textbox", { name: "Key file" });
    const save = screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
    await waitFor(() => expect((key as HTMLInputElement).disabled).toBe(false));
    fireEvent.change(key, { target: { value: "/keys/push.p8" } });
    expect(screen.getByText("The file must be named AuthKey_<Key ID>.p8")).toBeTruthy();
    expect(save.disabled).toBe(true);

    fireEvent.change(key, { target: { value: "/keys/AuthKey_ABC123DEF4.p8" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Team ID" }), { target: { value: "TEAM123456" } });
    fireEvent.click(save);
    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith({ apnsKeyFile: "/keys/AuthKey_ABC123DEF4.p8", apnsTeamId: "TEAM123456" }));
  });
});
