import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ConnectionSnapshot } from "../../../shared/contracts/connection";
import { skipMotionInTests } from "../../components/DialogShell/skip-motion";
import { overrideIpcFixtures } from "../../fixtures";
import { renderWithProviders } from "../../test/render";
import { resetConnectionRuntime } from "../connection";
import { DirectAccessNotice } from "./DirectAccessNotice";

const SANDBOX = "http://172.18.0.2:7700";
const snapshot = (directNotice: string | null, apiUrl = "http://127.0.0.1:7702"): ConnectionSnapshot => ({
  config: { apiUrl, token: "t", name: null, pairingUrl: null, source: "file" },
  configFile: "/c",
  machines: [],
  directNotice,
});

let restore: (() => void) | null = null;

describe("DirectAccessNotice", () => {
  beforeAll(() => skipMotionInTests());
  afterEach(() => {
    restore?.();
    restore = null;
    resetConnectionRuntime();
  });

  it("stays until dismissed", async () => {
    const dismissDirectNotice = vi.fn(() => snapshot(null));
    restore = overrideIpcFixtures({ connection: { load: () => snapshot(SANDBOX), dismissDirectNotice } });
    renderWithProviders(<DirectAccessNotice />);
    expect((await screen.findByRole("alert")).textContent).toContain("no isolation");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(dismissDirectNotice).toHaveBeenCalledOnce();
  });

  it("switches back to the sandbox in one click", async () => {
    const switchTo = vi.fn((_id: string) => snapshot(null, SANDBOX));
    restore = overrideIpcFixtures({ connection: { load: () => snapshot(SANDBOX), switchTo } });
    renderWithProviders(<DirectAccessNotice />);
    fireEvent.click(await screen.findByRole("button", { name: "Switch back to sandbox" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(switchTo).toHaveBeenCalledWith(SANDBOX);
  });

  it("is hidden otherwise", async () => {
    const load = vi.fn(() => snapshot(null));
    restore = overrideIpcFixtures({ connection: { load } });
    renderWithProviders(<DirectAccessNotice />);
    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
