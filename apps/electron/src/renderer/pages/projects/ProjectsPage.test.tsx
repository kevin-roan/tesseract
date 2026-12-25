// @vitest-environment-options {"url":"http://localhost/?features=sandbox"}
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { describe, expect, it } from "vitest";
import { renderRoutes } from "../../test/render";
import ProjectsPage from "./ProjectsPage";
import { overrideIpcFixtures } from "../../fixtures";

MotionGlobalConfig.skipAnimations = true;

const routes = [{ path: "/:pageId/*", element: <ProjectsPage /> }];

describe("ProjectsPage", () => {
  it("lists the fixture projects with tab counts", async () => {
    renderRoutes(routes, "/projects");
    expect(await screen.findByRole("button", { name: "northwind" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "tesseract" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "retail-app" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "store-production" })).toBeTruthy();
    const tabs = screen.getByRole("tablist", { name: "Project filter" });
    expect(within(tabs).getByRole("tab", { name: /All projects/ }).getAttribute("aria-selected")).toBe("true");
    await waitFor(() => expect(within(tabs).getByRole("tab", { name: /Active/ }).textContent).toContain("1"));
    expect(screen.getByText("1 running")).toBeTruthy();
  });

  it("filters with the search field and shows the no-match state", async () => {
    renderRoutes(routes, "/projects");
    await screen.findByRole("button", { name: "northwind" });
    fireEvent.click(screen.getByRole("button", { name: "Search projects" }));
    const field = await screen.findByRole("searchbox");
    fireEvent.change(field, { target: { value: "zzz" } });
    expect(await screen.findByText("No matching projects")).toBeTruthy();
    expect(screen.getByText("Nothing matches “zzz”.")).toBeTruthy();
    const clear = screen.getAllByRole("button", { name: "Clear search" }).find((button) => button.textContent === "Clear search");
    fireEvent.click(clear!);
    expect(await screen.findByRole("button", { name: "northwind" })).toBeTruthy();
  });

  it("moves a hidden project to the Hidden tab and back", async () => {
    renderRoutes(routes, "/projects");
    fireEvent.click(await screen.findByRole("button", { name: "Hide northwind" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "northwind" })).toBeNull());
    fireEvent.click(screen.getByRole("tab", { name: /Hidden/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Unhide northwind" }));
    expect(await screen.findByText("No hidden projects")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /All projects/ }));
    expect(await screen.findByRole("button", { name: "northwind" })).toBeTruthy();
  });

  it("closes and clears the search with one Escape", async () => {
    renderRoutes(routes, "/projects");
    await screen.findByRole("button", { name: "northwind" });
    fireEvent.keyDown(document.body, { key: "f", ctrlKey: true });
    const field = await screen.findByRole("searchbox");
    fireEvent.change(field, { target: { value: "zzz" } });
    expect(await screen.findByText("No matching projects")).toBeTruthy();
    fireEvent.keyDown(field, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("searchbox")).toBeNull());
    expect(await screen.findByRole("button", { name: "northwind" })).toBeTruthy();
  });

  it("ignores the search shortcut while a dialog is open", async () => {
    renderRoutes(routes, "/projects?dialog=create");
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: "Name" });
    fireEvent.keyDown(name, { key: "f", ctrlKey: true });
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("renders the project detail header and tabs", async () => {
    renderRoutes(routes, "/projects/tesseract");
    expect(await screen.findByRole("heading", { level: 1, name: "tesseract" })).toBeTruthy();
    expect(screen.getByText("/workspace/projects/tesseract")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start vibing" })).toBeTruthy();
    const sections = screen.getByRole("tablist", { name: "Project sections" });
    expect(within(sections).getAllByRole("tab").map((tab) => tab.textContent?.replace(/\d+/g, ""))).toEqual([
      "Chats",
      "Issues",
      "Processes",
      "Builds",
      "Artifacts",
      "Files",
      "Git",
      "Sync back",
    ]);
    expect(await screen.findByText("Node · bun")).toBeTruthy();
  });

  it("splits the detail actions into sandbox and host groups", async () => {
    renderRoutes(routes, "/projects/tesseract");
    const sandbox = await screen.findByRole("group", { name: "Sandbox" });
    expect(screen.getByRole("button", { name: "Start vibing" })).toBeTruthy();
    expect(within(sandbox).getByRole("button", { name: "Claude terminal" })).toBeTruthy();
    expect(within(sandbox).getByRole("button", { name: "Shell" })).toBeTruthy();
    const host = await screen.findByRole("group", { name: "This computer" });
    expect(await within(host).findByRole("button", { name: "Chat" })).toBeTruthy();
    expect(within(host).getByRole("button", { name: "Shell" })).toBeTruthy();
    expect(within(host).getByRole("button", { name: "Git" })).toBeTruthy();
    expect(within(host).getByText("tesseract")).toBeTruthy();
    expect(within(sandbox).queryByRole("button", { name: "Git" })).toBeNull();
  });

  it("opens a chat on this computer instead of a terminal", async () => {
    renderRoutes(routes, "/projects/tesseract");
    const host = await screen.findByRole("group", { name: "This computer" });
    fireEvent.click(await within(host).findByRole("button", { name: "Chat" }));
    const dialog = await screen.findByRole("dialog", { name: /Chat on this computer/ });
    expect(within(dialog).getByRole("textbox", { name: "Ask the agent to change this project on this computer…" })).toBeTruthy();
    expect(within(dialog).getByText("Runs on this computer, outside the sandbox, with your user's permissions.")).toBeTruthy();
    expect(await within(dialog).findByRole("button", { name: "Claude account for this project on this computer" })).toBeTruthy();
  });

  it("keeps the host group compact when the project has no copy here and no host machine is linked", async () => {
    const restore = overrideIpcFixtures({ masterHost: { state: () => ({ kind: "local" }) } });
    renderRoutes(routes, "/projects/northwind");
    const host = await screen.findByRole("group", { name: "This computer" });
    expect(within(host).getByText("Not linked")).toBeTruthy();
    expect(within(host).queryByRole("button")).toBeNull();
    restore();
  });

  it("shows the error state for a missing project", async () => {
    renderRoutes(routes, "/projects/tesseract-test-missing");
    expect(await screen.findByText("Couldn't load this project")).toBeTruthy();
    expect(screen.getByText("Project tesseract-test-missing not found")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("validates the create dialog", async () => {
    renderRoutes(routes, "/projects?dialog=create");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Becomes a folder in /workspace/projects.")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByText("Enter a project name.")).toBeTruthy();
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Name" }), { target: { value: "My App" } });
    expect(within(dialog).getByText("Created as /workspace/projects/my-app")).toBeTruthy();
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Git URL (optional)" }), { target: { value: "https://x/y.git" } });
    expect(within(dialog).getByRole("button", { name: "Clone" })).toBeTruthy();
  });

  it("swaps the name for a pseudonym when confidential", async () => {
    renderRoutes(routes, "/projects?dialog=create");
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: "Name" }) as HTMLInputElement;
    fireEvent.change(name, { target: { value: "Secret Client" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confidential" }));
    await waitFor(() => expect(name.value).toMatch(/^[a-z]+-[a-z]+$/));
    expect(name.readOnly).toBe(true);
    expect(within(dialog).getByRole("button", { name: "New pseudonym" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Confidential" }));
    await waitFor(() => expect(name.value).toBe("Secret Client"));
  });
});
