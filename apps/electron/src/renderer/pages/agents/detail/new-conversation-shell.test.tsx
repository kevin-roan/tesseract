import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runKeyCommand } from "../../../app/shortcuts/command-bus";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { resetAgentsUi, useAgentsUi } from "../../../features/agents/store";
import { useTerminalPanelStore } from "../../../features/terminals/panel-store";
import { projectTerminalSessions, useProjectTerminalsUi } from "../../../features/terminals/project-scope";
import { resetFixtureTerminals } from "../../../fixtures/terminals/data";
import { renderWithProviders } from "../../../test/render";
import { focusableTerminalHost, focusedTerminalId } from "../../../test/terminal-host";
import AgentsPage from "../AgentsPage";

MotionGlobalConfig.skipAnimations = true;

const PROJECT = "tesseract";
const shellButton = () => screen.queryByRole("button", { name: CONVERSATION_LABELS.openShellTooltip });

async function renderNew(projectId: string) {
  useAgentsUi.getState().openNew({ projectId });
  const router = createMemoryRouter([{ path: "/:pageId/*", element: <AgentsPage /> }], { initialEntries: ["/agents"] });
  renderWithProviders(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: "Start conversation" });
  // The project's name comes from the server: until then a shell can't be started.
  if (projectId) await screen.findByText(projectId);
  return router;
}

describe("shell of a new conversation", () => {
  let restore: () => void;
  beforeEach(() => {
    resetAgentsUi();
    restore = projectTerminalSessions.setHostFactory(focusableTerminalHost);
  });
  afterEach(() => {
    projectTerminalSessions.reset();
    useProjectTerminalsUi.getState().reset();
    useTerminalPanelStore.setState({ openProjects: [], placement: "bottom", groups: {} });
    restore();
    resetFixtureTerminals();
  });

  it.each([
    ["button", () => fireEvent.click(shellButton()!)],
    ["shortcut", () => act(() => void runKeyCommand("shellOpen"))],
  ])("opens in the picked project with the %s, without leaving the page", async (_name, open) => {
    const router = await renderNew(PROJECT);
    const path = router.state.location.pathname;
    open();
    await screen.findByRole("complementary", { name: "Project terminals" });
    await waitFor(() => expect(focusedTerminalId()).not.toBeNull());
    expect(useTerminalPanelStore.getState().openProjects).toEqual([PROJECT]);
    expect(router.state.location.pathname).toBe(path);
    expect(useAgentsUi.getState().view).toBe("new");
  });

  it("has no project shell without a project", async () => {
    await renderNew("");
    expect(shellButton()).toBeNull();
    expect(runKeyCommand("shellOpen")).toBe(false);
  });
});
