import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ConnectionSnapshot, SavedMachine } from "../../shared/contracts/connection";
import { resetConnectionRuntime } from "../app/connection";
import { overrideIpcFixtures } from "../fixtures/registry";
import { ROUTES } from "../app/routes";
import { runtime } from "../app/runtime";
import { serveHostController } from "../test/host-controller";
import { renderRoutes } from "../test/render";
import { SHELL_LABELS } from "./labels";

const URL = "http://127.0.0.1:1";

function connectedTo(machine: Partial<SavedMachine>): ConnectionSnapshot {
  return {
    config: { apiUrl: URL, token: "t", name: null, pairingUrl: null, source: "file" },
    configFile: "",
    machines: [{ id: URL, apiUrl: URL, name: "box", active: true, local: true, status: "offline", host: null, ...machine }],
  };
}

let restore: (() => void) | null = null;

afterEach(() => {
  restore?.();
  restore = null;
  resetConnectionRuntime();
});

describe("shell", () => {
  it("renders the navigation and the default page in fixture mode", async () => {
    renderRoutes(ROUTES, "/overview?fixtures");
    expect(await screen.findByRole("link", { name: /Agents/ })).toBeTruthy();
    expect(await screen.findByText("tesseract")).toBeTruthy();
  });

  it("keeps the wordmark out of the title bar on macOS, where the traffic lights would hide it", async () => {
    const { platform } = runtime;
    Object.assign(runtime, { platform: "darwin" });
    restore = () => Object.assign(runtime, { platform });
    renderRoutes(ROUTES, "/overview?fixtures");
    const wordmark = await screen.findByText(SHELL_LABELS.appName, { selector: "[class*=wordmark]" });
    expect(wordmark.closest("header")).toBeNull();
  });

  it("offers containers, domains and display while a sandbox is the active machine", async () => {
    restore = overrideIpcFixtures({ connection: { load: () => connectedTo({}) } });
    renderRoutes(ROUTES, "/overview?fixtures");
    for (const name of [/Containers/, /Domains/, /Display/]) expect(await screen.findByRole("link", { name })).toBeTruthy();
  });

  it("leaves them out on this computer", async () => {
    restore = serveHostController();
    renderRoutes(ROUTES, "/overview?fixtures");
    expect(await screen.findByRole("link", { name: /Agents/ })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("link", { name: /Domains/ })).toBeNull());
  });
});
