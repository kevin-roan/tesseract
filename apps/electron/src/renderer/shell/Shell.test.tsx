import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ConnectionSnapshot, SavedMachine } from "../../shared/contracts/connection";
import { resetConnectionRuntime } from "../app/connection";
import { overrideIpcFixtures } from "../fixtures/registry";
import { ROUTES } from "../app/routes";
import { runtime } from "../app/runtime";
import { serveHostController } from "../test/host-controller";
import { speechApi } from "../features/speech/engine";
import { playSpeech, stopSpeech, useSpeechStore } from "../features/speech/player";
import { createTestEngine } from "../features/speech/test-engine";
import { enterSpeechView } from "../features/speech/viewers";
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

  it("moves the player of a reply above the sidebar's composer once its chat is left", async () => {
    const real = speechApi.engine;
    speechApi.engine = createTestEngine().engine;
    restore = () => {
      act(stopSpeech);
      speechApi.engine = real;
    };
    renderRoutes(ROUTES, "/overview?fixtures");
    const composer = (await screen.findByRole("link", { name: /Agents/ })).closest("aside")!.querySelector("footer textarea");
    const leave = enterSpeechView(["run_x"]);
    act(() => playSpeech("run_x", "One here. Two here.", { source: { runId: "run_x" }, write: () => Promise.resolve(null) }));
    await waitFor(() => expect(useSpeechStore.getState().status).toBe("speaking"));
    expect(screen.queryByRole("region", { name: "Read aloud" })).toBeNull();
    leave();
    const player = await screen.findByRole("region", { name: "Read aloud" });
    expect(player.closest("footer")?.contains(composer)).toBe(true);
    expect(within(player).getByRole("button", { name: "Open the chat being read" }).textContent).toBe("One here.");
    fireEvent.click(within(player).getByRole("button", { name: "Stop reading" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Read aloud" })).toBeNull());
  });
});
