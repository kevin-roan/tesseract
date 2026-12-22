import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runKeyCommand } from "../../app/shortcuts/command-bus";
import type { ShortcutId } from "../../app/shortcuts/constants";
import { useShortcutActions } from "../../app/shortcuts/use-shortcut-actions";
import { hostTerminalSessions, useHostTerminalsUi } from "../../features/shell/scope";
import { useTerminalPanelStore } from "../../features/terminals/panel-store";
import { terminalSessions } from "../../features/terminals/sessions";
import { useTerminalsUi } from "../../features/terminals/store";
import { hostFixtureState, resetHostFixtures } from "../../fixtures/host/data";
import { overrideIpcFixtures } from "../../fixtures/registry";
import { FIXTURE_CLAUDE_ID, FIXTURE_SHELL_ID, resetFixtureTerminals } from "../../fixtures/terminals/data";
import { renderRoutes } from "../../test/render";
import { focusableTerminalHost, focusedTerminalId } from "../../test/terminal-host";
import ShellPage from "../shell/ShellPage";
import TerminalsPage from "./TerminalsPage";

const command = (id: ShortcutId) => {
  act(() => {
    runKeyCommand(id);
  });
};
const splits = () => useTerminalPanelStore.getState().groups["@terminals"]?.[0];

function Overview() {
  const actions = useShortcutActions();
  return (
    <>
      <button type="button" onClick={actions.shellOpen}>
        open
      </button>
      <button type="button" onClick={actions.shellNew}>
        new
      </button>
    </>
  );
}

function Location() {
  const { pathname, state } = useLocation();
  return <output aria-label="location">{`${pathname} ${JSON.stringify((state as { params?: unknown } | null)?.params ?? null)}`}</output>;
}

const ROUTES = [
  { path: "/overview", element: <Overview /> },
  {
    path: "/shell/*",
    element: (
      <>
        <Location />
        <ShellPage />
      </>
    ),
  },
  { path: "/terminals/*", element: <TerminalsPage /> },
];

describe("terminals page commands", () => {
  let restore: (() => void)[];
  beforeEach(() => {
    restore = [terminalSessions, hostTerminalSessions].map((sessions) => sessions.setHostFactory(focusableTerminalHost));
    restore.push(overrideIpcFixtures({ hostShell: { state: () => hostFixtureState() } }));
  });
  afterEach(() => {
    terminalSessions.reset();
    hostTerminalSessions.reset();
    useTerminalsUi.getState().reset();
    useHostTerminalsUi.getState().reset();
    useTerminalPanelStore.setState({ groups: {} });
    restore.forEach((undo) => undo());
    resetFixtureTerminals();
    resetHostFixtures();
  });

  it("focuses a shell, then starts new ones, and walks through the sessions", async () => {
    renderRoutes(ROUTES, "/terminals");
    await screen.findByText("Shell · Workspace");
    command("shellOpen");
    await waitFor(() => expect(focusedTerminalId()).toBe(FIXTURE_SHELL_ID));
    command("terminalNext");
    await waitFor(() => expect(focusedTerminalId()).toBe(FIXTURE_CLAUDE_ID));
    command("terminalNext");
    await waitFor(() => expect(focusedTerminalId()).toBe(FIXTURE_SHELL_ID));
    command("shellOpen");
    await waitFor(() => expect(focusedTerminalId()).toBe("trm_fixture_new_1"));
  });

  it("splits, zooms and closes panes", async () => {
    renderRoutes(ROUTES, `/terminals/${FIXTURE_SHELL_ID}`);
    await waitFor(() => expect(focusedTerminalId()).toBe(FIXTURE_SHELL_ID));
    await screen.findByText("Live");
    command("splitRight");
    await waitFor(() => expect(focusedTerminalId()).toBe("trm_fixture_new_1"));
    expect(splits()).toEqual({ split: "row", ids: [FIXTURE_SHELL_ID, "trm_fixture_new_1"] });
    expect(document.querySelectorAll("[data-terminal-pane][data-visible]")).toHaveLength(2);

    command("paneZoom");
    expect(document.querySelectorAll("[data-terminal-pane][data-visible]")).toHaveLength(1);
    expect(screen.queryByRole("listbox", { name: "Sessions" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Zoomed" }));
    expect(screen.getByRole("listbox", { name: "Sessions" })).toBeTruthy();

    command("paneClose");
    fireEvent.click(await screen.findByRole("button", { name: "Terminate & Delete" }));
    await waitFor(() => expect(focusedTerminalId()).toBe(FIXTURE_SHELL_ID));
  });

  it("opens the Shell page from elsewhere with the keyboard in a shell, once", async () => {
    renderRoutes(ROUTES, "/overview");
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    await waitFor(() => expect(focusedTerminalId()).not.toBeNull());
    expect(focusedTerminalId()).not.toBe("trm_host_new_1");
    await waitFor(() => expect(screen.getByLabelText("location").textContent).toBe("/shell null"));
    command("terminalToggle");
    fireEvent.click(await screen.findByRole("button", { name: "new" }));
    await waitFor(() => expect(focusedTerminalId()).toBe("trm_host_new_1"));
  });
});
