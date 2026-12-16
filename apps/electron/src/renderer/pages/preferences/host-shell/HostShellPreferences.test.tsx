import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSettingsFixture, settingsFixtures } from "../../../fixtures/app-settings/ipc";
import { TAILNET_NEEDS_LOGIN, TAILNET_RUNNING } from "../../../fixtures/account/data";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { skipMotionDuringTests } from "../../../onboarding/shell/test-motion";
import { renderRoutes } from "../../../test/render";
import HostShellPreferences from "./HostShellPreferences";

const restores: (() => void)[] = [];
const EXTERNAL = "Running outside Tesseract · https://workstation.tail1234.ts.net:8443";

skipMotionDuringTests();

beforeEach(() => {
  resetSettingsFixture();
  restores.push(overrideIpcFixtures(settingsFixtures));
});

afterEach(() => {
  restores.splice(0).forEach((restore) => restore());
});

function render() {
  return renderRoutes([{ path: "*", element: <HostShellPreferences /> }], "/overview?preferences=host-shell");
}

function switchFor(title: string): HTMLElement {
  const row = screen.getByText(title).closest("[class*=row]") as HTMLElement;
  return within(row).getByRole("switch");
}

describe("HostShellPreferences", () => {
  it("shows an external daemon as on but locked", async () => {
    render();
    expect(await screen.findByText(EXTERNAL)).toBeTruthy();
    const serve = switchFor("Serve host shell");
    expect(serve.getAttribute("aria-checked")).toBe("true");
    expect((serve as HTMLButtonElement).disabled || serve.getAttribute("aria-disabled") === "true").toBe(true);
    expect(screen.getByText("Set · phones unlock with it")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Change…" })).toBeTruthy();
  });

  it("saves the autostart switch", async () => {
    const setAutostart = vi.fn((autostart: boolean) => ({ ...settingsFixtures.hostShell!.state!(), autostart }) as never);
    restores.push(overrideIpcFixtures({ hostShell: { setAutostart } }));
    render();
    await screen.findByText(EXTERNAL);
    fireEvent.click(switchFor("Start with Tesseract"));
    await waitFor(() => expect(setAutostart).toHaveBeenCalledWith(true));
  });

  it("shows the Tesseract Network node and saves its mode", async () => {
    const setMode = vi.fn((mode: "auto" | "on" | "off") => ({ ...TAILNET_RUNNING, mode }));
    restores.push(overrideIpcFixtures({ tailnet: { state: () => TAILNET_RUNNING, setMode } }));
    render();
    expect(await screen.findByText("Connected · http://devbox-host.tail1234.ts.net:7701")).toBeTruthy();
    expect(screen.getByText("Signed in as dev@example.com. This computer is devbox-host.")).toBeTruthy();
    expect(screen.getByText(/Taildrop are saved in \/home\/dev\/Downloads\/Tesseract/)).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Automatic/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: /^Off/ }));
    await waitFor(() => expect(setMode).toHaveBeenCalledWith("off"));
  });

  it("signs in with Tailscale while the node waits for a login", async () => {
    const signIn = vi.fn(() => TAILNET_RUNNING);
    restores.push(overrideIpcFixtures({ tailnet: { state: () => TAILNET_NEEDS_LOGIN, signIn } }));
    render();
    fireEvent.click(await screen.findByRole("button", { name: "Sign in with Tailscale" }));
    await waitFor(() => expect(signIn).toHaveBeenCalledTimes(1));
  });

  it("rotates the token after confirming", async () => {
    const rotateToken = vi.fn(() => settingsFixtures.hostShell!.state!() as never);
    restores.push(overrideIpcFixtures({ hostShell: { rotateToken } }));
    render();
    fireEvent.click(await screen.findByRole("button", { name: "Rotate…" }));
    expect(await screen.findByText("Rotate the host token?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rotate" }));
    await waitFor(() => expect(rotateToken).toHaveBeenCalledTimes(1));
  });

  it("opens the PIN dialog", async () => {
    render();
    fireEvent.click(await screen.findByRole("button", { name: "Change…" }));
    expect(await screen.findByText("Host shell PIN")).toBeTruthy();
  });
});
