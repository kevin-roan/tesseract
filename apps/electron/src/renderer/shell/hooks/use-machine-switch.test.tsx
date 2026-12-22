import { act, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import type { ConnectionSnapshot } from "../../../shared/contracts/connection";
import { resetConnectionRuntime } from "../../app/connection";
import { connectionController } from "../../app/connection/runtime";
import { ROUTES } from "../../app/routes";
import { ALL_PROJECTS_KEY } from "../../features/agents/constants";
import { resetAgentsUi, useAgentsUi } from "../../features/agents/store";
import { resetChatFilters, useChatFilters } from "../../features/overview/chats-store";
import { emitFixtureEvent, overrideIpcFixtures } from "../../fixtures/registry";
import { renderWithProviders } from "../../test/render";
import { useComposerProject } from "./use-composer-project";

const HERE = "http://127.0.0.1:7700";
const THERE = "http://10.0.0.2:7700";
const SLOW = { timeout: 5000 };

const snapshot = (apiUrl: string, name: string | null = null): ConnectionSnapshot => ({
  config: { apiUrl, token: "t", name, pairingUrl: null, source: "file" },
  configFile: "/c",
  machines: [HERE, THERE].map((id) => ({ id, apiUrl: id, name: null, active: id === apiUrl, local: id === HERE, status: "online", host: null })),
});

let restore: (() => void) | null = null;

async function open(entry: Parameters<typeof createMemoryRouter>[1]) {
  restore = overrideIpcFixtures({ connection: { load: () => snapshot(HERE), switchTo: (id) => snapshot(id) } });
  const router = createMemoryRouter(ROUTES, entry);
  renderWithProviders(<RouterProvider router={router} />);
  await waitFor(() => expect(connectionController().state.status).toBe("online"), SLOW);
  return router;
}

const view = () => document.querySelector("[data-page-view]");

afterEach(() => {
  restore?.();
  restore = null;
  resetConnectionRuntime();
  resetAgentsUi();
  resetChatFilters();
});

describe("useMachineSwitch", () => {
  it("closes the open chat and drops the old machine's selections", async () => {
    const router = await open({ initialEntries: [{ pathname: "/agents", state: { params: { runId: "run_old" }, at: 1 } }] });
    await waitFor(() => expect(useAgentsUi.getState().selectedRunId).toBe("run_old"), SLOW);
    useChatFilters.getState().setProject("old-project");
    useComposerProject.getState().setProjectId("old-project");
    const before = view();
    await act(async () => void (await connectionController().switchTo(THERE)));
    expect(await screen.findByText("No conversation selected", {}, SLOW)).toBeTruthy();
    expect(useAgentsUi.getState()).toMatchObject({ selectedRunId: null, view: "empty" });
    expect(useChatFilters.getState().project).toBe(ALL_PROJECTS_KEY);
    expect(useComposerProject.getState().projectId).toBeNull();
    expect(router.state.location).toMatchObject({ pathname: "/agents", state: null });
    expect(view()).not.toBe(before);
  });

  it("returns to the page's root when the switch comes from elsewhere, keeping preferences open", async () => {
    const router = await open({ initialEntries: ["/projects/tesseract?preferences=connection&tab=git"] });
    await act(async () => emitFixtureEvent("connection", "changed", snapshot(THERE)));
    await waitFor(() => expect(router.state.location).toMatchObject({ pathname: "/projects", search: "?preferences=connection" }), SLOW);
  });

  it("leaves the screen alone when the same machine is renamed", async () => {
    const router = await open({ initialEntries: ["/projects/tesseract"] });
    const before = view();
    await act(async () => emitFixtureEvent("connection", "changed", snapshot(HERE, "Renamed")));
    expect(router.state.location.pathname).toBe("/projects/tesseract");
    expect(view()).toBe(before);
  });
});
