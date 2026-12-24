import { routePatterns, type AgentRun, type StartAgentRun } from "@tesseract/protocol";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WindowState } from "../../../shared/contracts/window";
import { ROUTES } from "../../app/routes";
import { INCOGNITO_LABELS } from "../../components/IncognitoButton";
import { useQuickRunsStore } from "../../features/agents/quick-runs-store";
import { resetAgentsUi, useAgentsUi } from "../../features/agents/store";
import { emitFixtureEvent, httpFixtures, overrideIpcFixtures } from "../../fixtures/registry";
import { renderRoutes } from "../../test/render";
import { CAPSULE_LABELS, FLOATING_CHAT_LABELS as L } from "./labels";

const openInMain = vi.fn();
const openMain = vi.fn();
let restore: () => void;

beforeEach(() => {
  resetAgentsUi();
  useQuickRunsStore.setState({ ids: [] });
  openInMain.mockReset();
  openMain.mockReset();
  let started = 0;
  httpFixtures.unshift({
    method: "POST",
    path: routePatterns.rest.agentRuns,
    respond: ({ body }) => {
      const { prompt, projectId = null } = body as StartAgentRun;
      started += 1;
      return { ...sampleAgentRun, id: `run_quick_${started}`, sessionId: null, title: null, prompt, projectId, state: "running", archivedAt: null } satisfies AgentRun;
    },
  });
  restore = overrideIpcFixtures({ window: { openInMain, openMain } });
});

afterEach(() => {
  restore();
  httpFixtures.shift();
});

async function send(prompt: string, button: string = L.send) {
  const input = await screen.findByLabelText<HTMLTextAreaElement>(L.placeholder, {}, { timeout: 5000 });
  fireEvent.change(input, { target: { value: prompt } });
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>("button", { name: button }).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: button }));
  await screen.findByRole("button", { name: prompt });
}

describe("FloatingChat", () => {
  it("stays on the composer and stacks a card per prompt, newest first", async () => {
    renderRoutes(ROUTES, "/float");
    await send("First prompt");
    await send("Second prompt");
    expect(screen.getByLabelText<HTMLTextAreaElement>(L.placeholder).value).toBe("");
    expect(useAgentsUi.getState().view).toBe("new");
    expect(useQuickRunsStore.getState().ids).toEqual(["run_quick_2", "run_quick_1"]);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("opens a card in the main window and settles it without opening", async () => {
    renderRoutes(ROUTES, "/float");
    await send("Fix the build");
    fireEvent.click(screen.getByRole("button", { name: "Fix the build" }));
    expect(openInMain).toHaveBeenCalledWith("run_quick_1");
    fireEvent.click(screen.getByRole("button", { name: L.settleRun("Fix the build") }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Fix the build" })).toBeNull());
    expect(openInMain).toHaveBeenCalledOnce();
  });

  it("previews a card on right-click, not on hover, and closes it on Escape or a click", async () => {
    const previewChat = vi.fn();
    const undo = overrideIpcFixtures({ window: { previewChat } });
    renderRoutes(ROUTES, "/float");
    await send("Fix the build");
    const card = screen.getByRole("listitem");
    fireEvent.pointerEnter(card);
    fireEvent.pointerDown(card, { button: 2 });
    expect(previewChat).not.toHaveBeenCalled();
    expect(fireEvent.contextMenu(card)).toBe(false);
    await waitFor(() => expect(previewChat).toHaveBeenCalledExactlyOnceWith("run_quick_1"));
    fireEvent.keyDown(card, { key: "Escape" });
    await waitFor(() => expect(previewChat).toHaveBeenLastCalledWith(null));
    fireEvent.contextMenu(card);
    await waitFor(() => expect(previewChat).toHaveBeenLastCalledWith("run_quick_1"));
    fireEvent.pointerDown(document.body, { button: 0 });
    await waitFor(() => expect(previewChat).toHaveBeenLastCalledWith(null));
    undo();
  });

  it("sends to the main window: starts the run, keeps its card and opens it there", async () => {
    renderRoutes(ROUTES, "/float");
    await send("Plain send");
    expect(openInMain).not.toHaveBeenCalled();
    await send("Ship it", L.sendToMain);
    await waitFor(() => expect(openInMain).toHaveBeenCalledExactlyOnceWith("run_quick_2"));
    expect(useAgentsUi.getState().view).toBe("new");
  });

  it("minimizes to a capsule and keeps the draft when it opens again", async () => {
    let state: WindowState = { maximized: false, fullscreen: false, focused: true, visible: true, collapsed: false, zoom: 1, systemDark: true };
    const setFloatingCollapsed = vi.fn((collapsed: boolean) => {
      state = { ...state, collapsed };
      emitFixtureEvent("window", "state", state);
    });
    const undo = overrideIpcFixtures({ window: { state: () => state, setFloatingCollapsed } });
    renderRoutes(ROUTES, "/float");
    const input = await screen.findByLabelText<HTMLTextAreaElement>(L.placeholder);
    fireEvent.change(input, { target: { value: "Half a thought" } });
    fireEvent.click(screen.getByRole("button", { name: L.minimize }));
    const capsule = await screen.findByTitle(CAPSULE_LABELS.openHint);
    expect(setFloatingCollapsed).toHaveBeenLastCalledWith(true);
    expect(screen.queryByRole("button", { name: L.minimize })).toBeNull();
    fireEvent.click(capsule);
    await screen.findByRole("button", { name: L.minimize });
    expect(setFloatingCollapsed).toHaveBeenLastCalledWith(false);
    expect(screen.getByLabelText<HTMLTextAreaElement>(L.placeholder).value).toBe("Half a thought");
    undo();
  });

  it("toggles incognito", async () => {
    renderRoutes(ROUTES, "/float");
    fireEvent.click(await screen.findByRole("button", { name: INCOGNITO_LABELS.off }));
    fireEvent.click(await screen.findByRole("button", { name: INCOGNITO_LABELS.on }));
    expect(await screen.findByRole("button", { name: INCOGNITO_LABELS.off })).toBeTruthy();
  });

  it("shows the brand with minimize, expand and close but no maximize", async () => {
    renderRoutes(ROUTES, "/float");
    fireEvent.click(await screen.findByRole("button", { name: L.expand }));
    expect(openMain).toHaveBeenCalledOnce();
    expect(screen.getByText("Tesseract")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.getByRole("button", { name: L.minimize })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Maximize" })).toBeNull();
  });
});
