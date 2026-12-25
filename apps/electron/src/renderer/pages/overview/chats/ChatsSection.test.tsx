import { fireEvent, render, screen, within } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ChatRowItem, OverviewChatsModel } from "../../../features/overview/chats-types";
import { ChatsSection } from "./ChatsSection";

const project = { id: "alpha", name: "Alpha", logo: null, tint: 2 };

function chat(overrides: Partial<ChatRowItem>): ChatRowItem {
  return {
    id: "run-1",
    title: "Fix the login screen",
    project,
    state: "succeeded",
    stateLabel: "Done",
    tone: "info",
    running: false,
    archived: false,
    unseen: false,
    attention: false,
    needsMe: false,
    time: "5m ago",
    timeTitle: "16 Dec 2026, 10:00",
    meta: "12.4k tokens",
    followUp: false,
    fork: null,
    preview: "",
    canRetry: false,
    canArchive: true,
    canUnarchive: false,
    ...overrides,
  };
}

function fakeModel(overrides: Partial<OverviewChatsModel> = {}): OverviewChatsModel {
  return {
    filters: { view: "chats", status: "active", project: "__all__", grouping: "date", query: "" },
    range: "recent",
    setRange: vi.fn(),
    viewOptions: [
      { id: "chats", label: "Chats", count: 2 },
      { id: "projects", label: "Projects", count: 1 },
    ],
    statusOptions: [
      { id: "active", label: "Active", count: 2 },
      { id: "running", label: "Running", count: 1 },
      { id: "attention", label: "Needs you", count: 1 },
      { id: "finished", label: "Finished", count: 1 },
      { id: "archived", label: "Archived", count: null },
    ],
    groupingOptions: [
      { id: "date", label: "Date", count: null },
      { id: "project", label: "Project", count: null },
      { id: "status", label: "Status", count: null },
    ],
    projectOptions: [{ id: "alpha", label: "Alpha", project, count: 2 }],
    projectLabel: null,
    filtered: false,
    groups: [
      {
        key: "today",
        label: "Today",
        icon: null,
        project: null,
        items: [chat({ id: "run-1", attention: true }), chat({ id: "run-2", title: "Add dark mode", state: "running", running: true })],
      },
    ],
    projects: [],
    total: 2,
    placeholder: null,
    setView: vi.fn(),
    setStatus: vi.fn(),
    setProject: vi.fn(),
    setGrouping: vi.fn(),
    setQuery: vi.fn(),
    clearFilters: vi.fn(),
    openChat: vi.fn(),
    openProject: vi.fn(),
    showProjectChats: vi.fn(),
    newChat: vi.fn(),
    retry: vi.fn(),
    archive: vi.fn(),
    unarchive: vi.fn(),
    ...overrides,
  };
}

describe("ChatsSection", () => {
  let skip: boolean | undefined;
  beforeAll(() => {
    skip = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = true;
  });
  afterAll(() => {
    MotionGlobalConfig.skipAnimations = skip;
  });

  it("renders grouped rows that open and archive chats", () => {
    const model = fakeModel();
    render(<ChatsSection model={model} />);
    expect(screen.getByText("2 chats")).toBeTruthy();
    const today = screen.getByRole("list", { name: "Today" });
    expect(within(today).getAllByRole("listitem")).toHaveLength(2);
    expect(within(screen.getByLabelText("Fix the login screen")).getByText("Needs you")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Fix the login screen"));
    expect(model.openChat).toHaveBeenCalledWith("run-1");

    fireEvent.keyDown(screen.getByLabelText("Add dark mode"), { key: "Enter" });
    expect(model.openChat).toHaveBeenCalledWith("run-2");

    fireEvent.click(within(screen.getByLabelText("Fix the login screen")).getAllByRole("button", { name: "Archive" })[0]!);
    expect(model.archive).toHaveBeenCalledWith("run-1");
    expect(model.openChat).toHaveBeenCalledTimes(2);
  });

  it("shows a retry action only for failed chats", () => {
    const model = fakeModel({
      groups: [
        {
          key: "today",
          label: "Today",
          icon: null,
          project: null,
          items: [
            chat({ id: "run-ok", title: "Finished chat", canRetry: false }),
            chat({ id: "run-failed", title: "Broken chat", state: "failed", stateLabel: "Failed", canRetry: true }),
          ],
        },
      ],
    });
    render(<ChatsSection model={model} />);
    expect(within(screen.getByLabelText("Finished chat")).queryByRole("button", { name: "Retry" })).toBeNull();
    fireEvent.click(within(screen.getByLabelText("Broken chat")).getByRole("button", { name: "Retry" }));
    expect(model.retry).toHaveBeenCalledWith("run-failed");
    expect(model.openChat).not.toHaveBeenCalled();
  });

  it("moves focus between rows with the arrow keys", () => {
    render(<ChatsSection model={fakeModel()} />);
    const first = screen.getByLabelText("Fix the login screen");
    const second = screen.getByLabelText("Add dark mode");
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);
    fireEvent.keyDown(second, { key: "ArrowUp" });
    expect(document.activeElement).toBe(first);
  });

  it("routes filter controls to the model setters", () => {
    const model = fakeModel({ filtered: true });
    render(<ChatsSection model={model} />);
    fireEvent.click(screen.getByRole("tab", { name: /Running/ }));
    expect(model.setStatus).toHaveBeenCalledWith("running");
    fireEvent.click(screen.getByRole("radio", { name: "Projects" }));
    expect(model.setView).toHaveBeenCalledWith("projects");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "login" } });
    expect(model.setQuery).toHaveBeenCalledWith("login");

    fireEvent.click(screen.getByRole("button", { name: "Project: All projects" }));
    fireEvent.click(screen.getByRole("option", { name: /Alpha/ }));
    expect(model.setProject).toHaveBeenCalledWith("alpha");

    fireEvent.click(screen.getByRole("button", { name: "Group by: Date" }));
    fireEvent.click(screen.getByRole("option", { name: /Status/ }));
    expect(model.setGrouping).toHaveBeenCalledWith("status");

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(model.clearFilters).toHaveBeenCalled();
  });

  it("focuses the search field with the slash key", () => {
    render(<ChatsSection model={fakeModel()} />);
    fireEvent.keyDown(document.body, { key: "/" });
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
  });

  it("shows the empty placeholder with its action", () => {
    const model = fakeModel({
      groups: [],
      total: 0,
      filtered: true,
      placeholder: { kind: "empty", title: "Nothing matches", message: "No chats match these filters.", canClear: true },
    });
    render(<ChatsSection model={model} />);
    expect(screen.getByText("Nothing matches")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
    const clears = screen.getAllByRole("button", { name: "Clear filters" });
    fireEvent.click(clears[clears.length - 1]!);
    expect(model.clearFilters).toHaveBeenCalled();
  });

  it("lists projects and shows their chats", () => {
    const model = fakeModel({
      filters: { view: "projects", status: "active", project: "__all__", grouping: "date", query: "" },
      total: 1,
      projects: [{ key: "alpha", project, framework: "Expo", chats: 3, running: 1, attention: 0, lastActive: "2h ago", confidential: false, openable: true }],
    });
    render(<ChatsSection model={model} />);
    expect(screen.getByText("1 project")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: /Running/ })).toBeNull();
    fireEvent.click(screen.getByLabelText("Alpha"));
    expect(model.openProject).toHaveBeenCalledWith("alpha");
    fireEvent.click(screen.getByRole("button", { name: "Show chats" }));
    expect(model.showProjectChats).toHaveBeenCalledWith("alpha");
  });
});
