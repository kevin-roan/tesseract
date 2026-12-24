import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Issue } from "@tesseract/protocol";
import { MotionGlobalConfig } from "motion/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { findIssue, fixtureIssue, issuesWorld, resetIssuesWorld } from "../../fixtures/projects-issues/data";
import { renderRoutes } from "../../test/render";

const listeners = new Map<string, (event: unknown) => void>();
const navigate = vi.fn();

vi.mock("../../app/connection", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useServerEvent: (type: string, listener: (event: unknown) => void) => {
    listeners.set(type, listener);
  },
}));

vi.mock("../../app/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigateTo: () => navigate,
}));

const { default: IssuesPage } = await import("./IssuesPage");

const row = (identifier: string) => screen.queryByLabelText(new RegExp(`^${identifier} `));
const filters = () => screen.getByRole("group", { name: "Issue filters" });

async function renderPage() {
  renderRoutes([{ path: "/:pageId/*", element: <IssuesPage /> }], "/issues");
  await waitFor(() => expect(row("ISSUE-1")).toBeTruthy());
}

async function choose(scope: HTMLElement, picker: string, option: string) {
  fireEvent.click(within(scope).getByRole("button", { name: picker }));
  await act(async () => {
    fireEvent.click(await screen.findByRole("option", { name: option }));
  });
}

async function emit(type: string, event: object) {
  await act(async () => {
    listeners.get(type)?.({ type, ...event });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("IssuesPage", () => {
  let skip: boolean | undefined;
  beforeAll(() => {
    skip = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = true;
  });
  afterAll(() => {
    MotionGlobalConfig.skipAnimations = skip;
  });
  beforeEach(() => {
    resetIssuesWorld();
    listeners.clear();
    navigate.mockReset();
  });

  it("shows a kanban board by default and a status-grouped list on request", async () => {
    await renderPage();
    for (const column of ["Backlog", "Todo", "In Progress", "In Review", "Done", "Canceled"]) {
      expect(screen.getByRole("region", { name: column })).toBeTruthy();
    }
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Layout" })).getByRole("radio", { name: "List" }));
    expect(screen.getByRole("heading", { name: "Backlog" })).toBeTruthy();
  });

  it("lists every project's issues and the ones without a project, grouped by status", async () => {
    await renderPage();
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Layout" })).getByRole("radio", { name: "List" }));
    for (const heading of ["Backlog", "Todo", "In Progress", "In Review", "Done", "Canceled"]) {
      expect(screen.getByRole("heading", { name: heading })).toBeTruthy();
    }
    expect(row("TESSERACT-3")).toBeTruthy();
    expect(row("TESSERACT-MOBILE-3")).toBeTruthy();
    const standalone = row("ISSUE-1") as HTMLElement;
    expect(within(standalone).getByRole("img", { name: "Dana" })).toBeTruthy();
    expect(within(row("TESSERACT-3") as HTMLElement).getByRole("status", { name: "The agent is working" })).toBeTruthy();
  });

  it("filters by assignee and by project", async () => {
    await renderPage();
    fireEvent.click(within(filters()).getByRole("radio", { name: "People" }));
    expect(row("ISSUE-1")).toBeTruthy();
    expect(row("ISSUE-2")).toBeNull();
    expect(row("TESSERACT-3")).toBeNull();
    fireEvent.click(within(filters()).getByRole("radio", { name: "All" }));
    await choose(filters(), "Project", "No project");
    expect(row("ISSUE-1")).toBeTruthy();
    expect(row("ISSUE-2")).toBeTruthy();
    expect(row("TESSERACT-3")).toBeNull();
    fireEvent.click(within(filters()).getByRole("radio", { name: "Agent" }));
    expect(screen.getByText("No issues match these filters.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(row("TESSERACT-3")).toBeTruthy();
  });

  it("creates an issue without a project for someone else", async () => {
    await renderPage();
    fireEvent.click(within(filters()).getByRole("button", { name: /New issue/ }));
    const dialog = await screen.findByRole("dialog", { name: /New issue/ });
    expect(within(dialog).getByRole("button", { name: "Project" }).textContent).toContain("No project");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Title" }), { target: { value: "Order new laptops" } });
    await choose(dialog, "Assignee", "Someone else…");
    const name = within(dialog).getByRole("combobox", { name: "Assignee name" });
    fireEvent.change(name, { target: { value: "  Robin " } });
    fireEvent.keyDown(name, { key: "Enter" });
    expect(within(dialog).getByRole("button", { name: "Assignee" }).textContent).toContain("Robin");
    fireEvent.click(within(dialog).getByRole("button", { name: "Create issue" }));
    await waitFor(() => expect(row("ISSUE-3")).toBeTruthy());
    expect(issuesWorld().issues.find((issue) => issue.title === "Order new laptops")).toMatchObject({
      projectId: null,
      assignee: "person",
      assigneeName: "Robin",
    });
  });

  it("moves an issue to another project and reassigns it from the detail panel", async () => {
    await renderPage();
    fireEvent.click(row("ISSUE-2") as HTMLElement);
    const sheet = await screen.findByRole("dialog", { name: "ISSUE-2" });
    await choose(sheet, "Assignee", "Dana");
    await waitFor(() => expect(findIssue("iss_standalone2")).toMatchObject({ assignee: "person", assigneeName: "Dana" }));
    await choose(sheet, "Project", "tesseract");
    await waitFor(() => expect(findIssue("iss_standalone2")?.projectId).toBe("tesseract"));
    await waitFor(() => expect(row("TESSERACT-9")).toBeTruthy());
  });

  it("opens Claude's run in the Agents page", async () => {
    await renderPage();
    fireEvent.click(row("TESSERACT-3") as HTMLElement);
    const sheet = await screen.findByRole("dialog", { name: "TESSERACT-3" });
    fireEvent.click(within(sheet).getByRole("button", { name: "View run" }));
    expect(navigate).toHaveBeenCalledWith("agents", { runId: (findIssue("iss_tesseract3") as Issue).agentRunId });
  });

  it("applies live issue events", async () => {
    await renderPage();
    await emit("issue.updated", { issue: fixtureIssue(null, 7, { title: "From the phone", status: "todo" }) });
    expect(row("ISSUE-7")).toBeTruthy();
    await emit("issue.deleted", { id: "iss_standalone1", projectId: null });
    expect(row("ISSUE-1")).toBeNull();
  });
});
