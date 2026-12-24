import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { restPaths } from "@tesseract/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import InboxPage from "./InboxPage";
import { useToastStore } from "../../components/Toast";
import { fixtureAttentionItems } from "../../fixtures/agents/data";
import { resetAgentsFixtures, SCENARIOS } from "../../fixtures/agents/http";
import { httpFixtures } from "../../fixtures/registry";
import { reply, type HttpFixtureRoute } from "../../fixtures/types";
import { useHeaderStore } from "../../shell/header-store";
import { renderRoutes } from "../../test/render";

const navigate = vi.fn();

vi.mock("../../app/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigateTo: () => navigate,
}));

function Header() {
  return <header>{useHeaderStore((state) => state.actions)}</header>;
}

function renderPage() {
  const element = (
    <>
      <Header />
      <InboxPage />
    </>
  );
  return renderRoutes([{ path: "/:pageId/*", element }], "/inbox");
}

const routes: HttpFixtureRoute[] = [];

function serve(route: HttpFixtureRoute) {
  routes.push(route);
  httpFixtures.unshift(route);
}

describe("InboxPage", () => {
  beforeEach(() => {
    resetAgentsFixtures();
    navigate.mockReset();
    window.history.replaceState(null, "", `/?scenario=${SCENARIOS.attention}`);
  });
  afterEach(() => {
    for (const route of routes.splice(0)) httpFixtures.splice(httpFixtures.indexOf(route), 1);
    window.history.replaceState(null, "", "/");
  });

  it("opens an item where it happened and marks it read", async () => {
    renderPage();
    const waiting = await screen.findByRole("list", { name: "Needs you" });
    expect(within(waiting).getByText("Waiting for your reply")).toBeTruthy();
    fireEvent.click(within(waiting).getByText("Which emulator image should I use for the login test?"));
    expect(navigate).toHaveBeenCalledWith("agents", { runId: "run_fx01" });
    const earlier = await screen.findByRole("list", { name: "Earlier" });
    expect(within(earlier).getByText("Waiting for your reply")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("list", { name: "Needs you" })).toBeNull());
  });

  it("marks one item read without opening it", async () => {
    renderPage();
    const unread = await screen.findByRole("list", { name: "Unread" });
    fireEvent.click(within(unread).getByRole("button", { name: "Mark as read" }));
    await waitFor(() => expect(screen.queryByRole("list", { name: "Unread" })).toBeNull());
    expect(screen.getByRole("list", { name: "Needs you" })).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("marks everything read", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Mark all read" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Earlier" })).getAllByRole("listitem")).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Mark all read" })).toBeNull());
  });

  it("filters by project", async () => {
    const [question, file] = fixtureAttentionItems;
    const items = [question!, { ...file!, projectId: "tesseract" }];
    serve({ method: "GET", path: restPaths.inbox(), respond: () => ({ items, unreadCount: 2, attentionCount: 1 }) });
    renderPage();
    await screen.findByRole("list", { name: "Needs you" });
    fireEvent.click(screen.getByRole("button", { name: /^Project: All projects/ }));
    fireEvent.click(await screen.findByRole("option", { name: "tesseract" }));
    await waitFor(() => expect(screen.queryByRole("list", { name: "Needs you" })).toBeNull());
    expect(screen.getByText("northwind-release.apk")).toBeTruthy();
  });

  it("puts an item back and says why when marking it read fails", async () => {
    serve({ method: "POST", path: restPaths.inboxRead(), respond: () => reply(503, { error: { code: "unavailable", message: "Restarting" } }) });
    renderPage();
    fireEvent.click(within(await screen.findByRole("list", { name: "Unread" })).getByRole("button", { name: "Mark as read" }));
    await waitFor(() => expect(useToastStore.getState().queue.some((toast) => toast.message.startsWith("Couldn't mark as read"))).toBe(true));
    expect(await screen.findByRole("list", { name: "Unread" })).toBeTruthy();
  });

  it("shows the empty and error states", async () => {
    const respond = vi.fn<HttpFixtureRoute["respond"]>(() => reply(503, { error: { code: "unavailable", message: "Restarting" } }));
    serve({ method: "GET", path: restPaths.inbox(), respond });
    renderPage();
    expect(await screen.findByText("Inbox is unavailable")).toBeTruthy();
    respond.mockImplementation(() => ({ items: [], unreadCount: 0, attentionCount: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Nothing needs you")).toBeTruthy();
  });
});
