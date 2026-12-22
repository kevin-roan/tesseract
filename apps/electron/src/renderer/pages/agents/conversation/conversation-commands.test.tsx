import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runKeyCommand } from "../../../app/shortcuts/command-bus";
import type { ShortcutId } from "../../../app/shortcuts/constants";
import { keyContextValues } from "../../../app/shortcuts/context";
import { useTerminalPanelStore } from "../../../features/terminals/panel-store";
import { projectTerminalSessions, useProjectTerminalsUi } from "../../../features/terminals/project-scope";
import { CONVERSATION_RUNS, conversationDoneRun, conversationRunningRun } from "../../../fixtures/agents-conversation/data";
import { overrideIpcFixtures } from "../../../fixtures/registry";
import { resetFixtureTerminals } from "../../../fixtures/terminals/data";
import { renderRoutes } from "../../../test/render";
import { focusableTerminalHost, focusedTerminalId } from "../../../test/terminal-host";
import { ConversationView } from "./ConversationView";
import type { ConversationViewProps } from "./types";

const PROJECT = conversationDoneRun.projectId!;
const command = (id: ShortcutId) => {
  let handled = false;
  act(() => {
    handled = runKeyCommand(id);
  });
  return handled;
};
const composer = () => document.querySelector<HTMLTextAreaElement>("[data-composer] textarea")!;
const isOpen = () => useTerminalPanelStore.getState().openProjects.includes(PROJECT);
const dock = () => screen.getByRole("complementary", { name: "Project terminals" }).parentElement!;
const panes = () => useTerminalPanelStore.getState().groups[PROJECT]?.[0];

async function renderChat(props: Partial<ConversationViewProps> = {}) {
  renderRoutes([{ path: "/", element: <ConversationView runId={conversationDoneRun.id} runs={CONVERSATION_RUNS} names={{}} onSelectRun={vi.fn()} {...props} /> }], "/");
  await waitFor(() => expect(composer()).toBeTruthy());
  if (props.active !== false) await screen.findByRole("button", { name: "Shell" });
}

async function openShell() {
  command("shellOpen");
  await waitFor(() => expect(focusedTerminalId()).not.toBeNull());
  return focusedTerminalId()!;
}

async function splitInTwo() {
  const first = await openShell();
  command("splitRight");
  await waitFor(() => expect(panes()?.ids).toHaveLength(2));
  await waitFor(() => expect(focusedTerminalId()).toBe(panes()!.ids[1]));
  return [first, panes()!.ids[1]!] as const;
}

/** jsdom has no layout: the chat on top, the panes side by side below it. */
function layOut() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const id = this.dataset.terminalPane;
    const at = id ? (panes()?.ids.indexOf(id) ?? 0) : -1;
    return id ? new DOMRect(at * 400, 500, 400, 300) : new DOMRect(0, 0, 800, 500);
  });
}

describe("conversation commands", () => {
  const openChat = vi.fn();
  let cleanups: (() => void)[];
  beforeEach(() => {
    openChat.mockReset();
    cleanups = [projectTerminalSessions.setHostFactory(focusableTerminalHost), overrideIpcFixtures({ window: { openChat } })];
    globalThis.DOMRect ??= class {
      constructor(
        readonly x: number,
        readonly y: number,
        readonly width: number,
        readonly height: number,
      ) {}
      get left() {
        return this.x;
      }
      get top() {
        return this.y;
      }
      get right() {
        return this.x + this.width;
      }
      get bottom() {
        return this.y + this.height;
      }
    } as unknown as typeof DOMRect;
  });
  afterEach(() => {
    vi.restoreAllMocks();
    projectTerminalSessions.reset();
    useProjectTerminalsUi.getState().reset();
    useTerminalPanelStore.setState({ openProjects: [], placement: "bottom", groups: {} });
    cleanups.forEach((cleanup) => cleanup());
    resetFixtureTerminals();
  });

  it("opens a shell from the message box, then another one from the terminal", async () => {
    await renderChat();
    composer().focus();
    const first = await openShell();
    expect(isOpen()).toBe(true);
    expect(keyContextValues()).toMatchObject({ terminalFocus: true, chatOpen: true, terminalOpen: true });
    act(() => composer().focus());
    command("shellOpen");
    await waitFor(() => expect(focusedTerminalId()).toBe(first));
    command("shellOpen");
    await waitFor(() => expect(focusedTerminalId()).not.toBe(first));
    expect(useProjectTerminalsUi.getState().attached).toHaveLength(2);
    const second = focusedTerminalId();
    command("terminalNext");
    await waitFor(() => expect(focusedTerminalId()).toBe(first));
    command("terminalNext");
    await waitFor(() => expect(focusedTerminalId()).toBe(second));
  });

  it("toggles the panel, handing the keyboard over and back", async () => {
    await renderChat();
    command("terminalToggle");
    await waitFor(() => expect(focusedTerminalId()).not.toBeNull());
    command("terminalToggle");
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(composer());
    command("terminalToggle");
    await waitFor(() => expect(focusedTerminalId()).not.toBeNull());
  });

  it("splits the chat first, then the terminal", async () => {
    await renderChat();
    command("splitRight");
    await waitFor(() => expect(focusedTerminalId()).not.toBeNull());
    expect(useTerminalPanelStore.getState().placement).toBe("right");
    expect(panes()).toBeUndefined();
    command("splitDown");
    await waitFor(() => expect(panes()).toMatchObject({ split: "column" }));
  });

  it("moves the keyboard by position", async () => {
    await renderChat();
    const [first, second] = await splitInTwo();
    layOut();
    command("paneLeft");
    expect(focusedTerminalId()).toBe(first);
    command("paneLeft");
    expect(focusedTerminalId()).toBe(first);
    command("paneRight");
    expect(focusedTerminalId()).toBe(second);
    command("paneUp");
    expect(document.activeElement).toBe(composer());
    command("paneDown");
    expect(focusedTerminalId()).toBe(second);
  });

  it("resizes the split along its axis and the panel across it", async () => {
    layOut();
    await renderChat();
    const [first, second] = await splitInTwo();
    command("resizeLeft");
    expect(panes()?.shares?.[first]).toBeLessThan(panes()!.shares![second]!);
    const before = useTerminalPanelStore.getState().sizes.bottom;
    act(() => useTerminalPanelStore.setState((state) => ({ sizes: { ...state.sizes, bottom: 200 } })));
    command("resizeUp");
    expect(useTerminalPanelStore.getState().sizes.bottom).toBe(240);
    act(() => useTerminalPanelStore.setState((state) => ({ sizes: { ...state.sizes, bottom: before } })));
  });

  it("zooms the focused area and drops the zoom when moving", async () => {
    await renderChat();
    const [first] = await splitInTwo();
    command("paneZoom");
    expect(dock().dataset.zoom).toBe("terminal");
    expect(screen.getByRole("button", { name: "Zoomed" })).toBeTruthy();
    expect(document.querySelectorAll("[data-terminal-pane][data-visible]")).toHaveLength(1);
    layOut();
    command("paneLeft");
    expect(dock().dataset.zoom).toBeUndefined();
    expect(focusedTerminalId()).toBe(first);
    command("paneUp");
    command("paneZoom");
    expect(dock().dataset.zoom).toBe("main");
    fireEvent.click(screen.getByRole("button", { name: "Zoomed" }));
    expect(dock().dataset.zoom).toBeUndefined();
    expect(document.activeElement).toBe(composer());
  });

  it("closes the pane after asking, and returns to the message box after the last one", async () => {
    await renderChat();
    const [first, second] = await splitInTwo();
    command("paneClose");
    fireEvent.click(await screen.findByRole("button", { name: "Terminate & Delete" }));
    await waitFor(() => expect(focusedTerminalId()).toBe(first));
    expect(useProjectTerminalsUi.getState().attached).not.toContain(second);
    command("paneClose");
    fireEvent.click(await screen.findByRole("button", { name: "Terminate & Delete" }));
    await waitFor(() => expect(isOpen()).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(composer()));
  });

  it("only hides the panel when the chat has the keyboard", async () => {
    await renderChat();
    const id = await openShell();
    act(() => composer().focus());
    command("paneClose");
    expect(isOpen()).toBe(false);
    expect(useProjectTerminalsUi.getState().attached).toContain(id);
  });

  it("closes the other panes with one question", async () => {
    await renderChat();
    const [first, second] = await splitInTwo();
    command("paneCloseOthers");
    expect(await screen.findByText(/^The other terminal and/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Terminate & Delete" }));
    await waitFor(() => expect(useProjectTerminalsUi.getState().attached).toEqual([second]));
    expect(useProjectTerminalsUi.getState().attached).not.toContain(first);
  });

  it("sends the prefix key to the terminal", async () => {
    await renderChat();
    const id = await openShell();
    const input = vi.spyOn(projectTerminalSessions.get(id)!.link, "input");
    command("sendPrefix");
    expect(input).toHaveBeenCalledWith("\x0e");
  });

  it("runs the chat's own commands", async () => {
    const onManage = vi.fn();
    await renderChat({ onManage });
    command("chatDiff");
    expect(screen.getByRole("region", { name: "Changes" })).toBeTruthy();
    command("chatFocusComposer");
    expect(screen.queryByRole("region", { name: "Changes" })).toBeNull();
    expect(document.activeElement).toBe(composer());
    command("chatOpenWindow");
    expect(openChat).toHaveBeenCalledWith(conversationDoneRun.id);
    command("chatArchive");
    expect(onManage).toHaveBeenCalledWith("archive", expect.objectContaining({ id: conversationDoneRun.id }));
    command("chatStop");
    expect(screen.queryByRole("button", { name: "Stop run" })).toBeNull();
  });

  it("asks before stopping a running chat", async () => {
    await renderChat({ runId: conversationRunningRun.id, run: conversationRunningRun });
    command("chatStop");
    expect(await screen.findByRole("button", { name: "Stop run" })).toBeTruthy();
  });

  it("leaves every command alone while inactive", async () => {
    await renderChat({ active: false });
    for (const id of ["shellOpen", "chatFocusComposer", "chatClear", "paneLeft"] as const) expect(command(id)).toBe(false);
    expect(keyContextValues().chatOpen).toBe(false);
  });
});
