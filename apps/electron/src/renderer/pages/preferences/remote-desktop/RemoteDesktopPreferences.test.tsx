import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RemoteDesktopState } from "../../../../shared/contracts/remoteDesktop";
import { DEFAULT_SETTINGS } from "../../../../shared/defaults";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { REMOTE_DESKTOP_STATE } from "../../../fixtures/remote-desktop/data";
import { renderRoutes } from "../../../test/render";
import RemoteDesktopPreferences from "./RemoteDesktopPreferences";

const restores: (() => void)[] = [];
afterEach(() => restores.splice(0).forEach((restore) => restore()));

function render(state: Partial<RemoteDesktopState> = {}) {
  const updateSettings = vi.fn((patch: object) => ({ ...DEFAULT_SETTINGS, ...patch }));
  const openPermission = vi.fn();
  restores.push(
    overrideIpcFixtures({
      app: { settings: () => DEFAULT_SETTINGS, updateSettings },
      remoteDesktop: { state: () => ({ ...REMOTE_DESKTOP_STATE, ...state }), openPermission },
    }),
  );
  renderRoutes([{ path: "*", element: <RemoteDesktopPreferences /> }], "/overview?preferences=remote-desktop");
  return { updateSettings, openPermission };
}

describe("RemoteDesktopPreferences", () => {
  it("asks by default and saves another policy", async () => {
    const { updateSettings } = render();
    const ask = await screen.findByRole("radio", { name: /Ask every time/ });
    await waitFor(() => expect(ask.getAttribute("aria-checked")).toBe("true"));
    fireEvent.click(screen.getByRole("radio", { name: /^Off/ }));
    await waitFor(() => expect(updateSettings).toHaveBeenCalledWith({ remoteDesktopPolicy: "off" }));
  });

  it("explains Hyprland, where windows are listed on Wayland", async () => {
    render({ displayServer: "wayland" });
    expect(await screen.findByText("Hyprland")).toBeTruthy();
    expect(screen.queryByText("Choosing the screen")).toBeNull();
  });

  it("says why control does not work and explains Wayland", async () => {
    render({ displayServer: "wayland", capabilities: { ...REMOTE_DESKTOP_STATE.capabilities, windows: false, input: false, inputReason: "needs ydotool" } });
    expect(await screen.findByText("needs ydotool")).toBeTruthy();
    expect(screen.getByText("Choosing the screen")).toBeTruthy();
  });

  it("opens the macOS permission panes", async () => {
    const { openPermission } = render({ platform: "darwin", displayServer: null });
    const [screenRecording, accessibility] = await screen.findAllByRole("button", { name: /Open Settings/ });
    fireEvent.click(screenRecording!);
    fireEvent.click(accessibility!);
    expect(openPermission.mock.calls.flat()).toEqual(["screen", "accessibility"]);
  });
});
