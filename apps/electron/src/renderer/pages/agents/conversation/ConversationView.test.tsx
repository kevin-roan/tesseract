import { fireEvent, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CONVERSATION_RUNS, conversationDoneRun, conversationRunningRun } from "../../../fixtures/agents-conversation/data";
import { useLocation } from "react-router";
import { useToastStore } from "../../../components/Toast";
import { renderRoutes } from "../../../test/render";
import { ConversationView } from "./ConversationView";
import type { ConversationViewProps } from "./types";

function renderView(props: Partial<ConversationViewProps> & { runId: string }) {
  const onSelectRun = vi.fn();
  const view = renderRoutes(
    [{ path: "/", element: <ConversationView runs={CONVERSATION_RUNS} names={{ tesseract: "tesseract" }} onSelectRun={onSelectRun} {...props} /> }],
    "/",
  );
  return { ...view, onSelectRun };
}

function NewChatProbe() {
  const state = useLocation().state as { params?: unknown } | null;
  return <p>new chat {JSON.stringify(state?.params ?? null)}</p>;
}

function renderWithAgents(props: Partial<ConversationViewProps> & { runId: string }) {
  return renderRoutes(
    [
      { path: "/", element: <ConversationView runs={CONVERSATION_RUNS} names={{ tesseract: "tesseract" }} onSelectRun={vi.fn()} {...props} /> },
      { path: "/agents/*", element: <NewChatProbe /> },
    ],
    "/",
  );
}

async function typeClear() {
  await screen.findByText(/^Done in/);
  const input = screen.getByRole("textbox", { name: "Reply to Claude…" });
  fireEvent.change(input, { target: { value: "/cl" } });
  expect(await screen.findByRole("option", { name: /\/clear/ })).toBeTruthy();
  fireEvent.keyDown(input, { key: "Enter" });
  expect((input as HTMLTextAreaElement).value).toBe("/clear ");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(await screen.findByText("Clear this chat?")).toBeTruthy();
}

describe("ConversationView", () => {
  let skip: boolean | undefined;
  beforeAll(() => {
    skip = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = true;
  });
  afterAll(() => {
    MotionGlobalConfig.skipAnimations = skip;
  });

  it("loads a finished run and renders its timeline", async () => {
    renderView({ runId: conversationDoneRun.id });
    expect(await screen.findByText(/^Done in 1m 36s · 327k tokens/)).toBeTruthy();
    expect(screen.getAllByText("yes write this down to artiftecutre").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/what if the host machine/).length).toBeGreaterThan(0);
    expect(screen.queryByText("Run finished in 92.6 s, 6 turns, 327,230 tokens")).toBeNull();
    const steps = screen.getByRole("button", { name: "Show steps" });
    fireEvent.click(steps);
    expect(screen.getByText("Write")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Archive" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  });

  it("streams a running run and keeps the composer open for queued replies", async () => {
    renderView({ runId: conversationRunningRun.id, run: conversationRunningRun });
    expect(await screen.findByText("Working")).toBeTruthy();
    expect(await screen.findByText(/^Read · /)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Stop this run" })).toBeTruthy();
    expect(screen.queryByText("Replies send when Claude finishes.")).toBeNull();
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
    const input = screen.getByRole("textbox", { name: "Reply to Claude…" }) as HTMLTextAreaElement;
    expect(input.readOnly).toBe(false);
  });

  it("queues replies while the run works and removes one on request", async () => {
    const { onSelectRun } = renderView({ runId: conversationRunningRun.id, run: conversationRunningRun });
    await screen.findByText("Working");
    const input = screen.getByRole("textbox", { name: "Reply to Claude…" }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "Also add tests" } });
    expect(screen.getByRole("button", { name: "Queue reply" })).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(input.value).toBe("");
    expect(screen.getByText("Also add tests")).toBeTruthy();
    expect(screen.getByText("Queued, sends when the run finishes")).toBeTruthy();
    expect(onSelectRun).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Remove queued reply" }));
    expect(screen.queryByText("Also add tests")).toBeNull();
  });

  it("hands queued replies back as a draft when the run is stopped", async () => {
    renderView({ runId: conversationRunningRun.id, run: conversationRunningRun });
    await screen.findByText("Working");
    const input = screen.getByRole("textbox", { name: "Reply to Claude…" }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "Then deploy it" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop run" }));
    await waitFor(() => expect(input.value).toBe("Then deploy it"));
    expect(screen.queryByText("Queued, sends when the run finishes")).toBeNull();
  });

  it("starts a follow-up and selects the new run", async () => {
    const { onSelectRun } = renderView({ runId: conversationDoneRun.id });
    await screen.findByText(/^Done in/);
    const input = screen.getByRole("textbox", { name: "Reply to Claude…" });
    fireEvent.change(input, { target: { value: "Now commit it" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(expect.stringMatching(/^run_/)));
  });

  it("hints the sandbox's slash commands in the follow-up composer", async () => {
    renderView({ runId: conversationDoneRun.id });
    await screen.findByText(/^Done in/);
    const input = screen.getByRole("textbox", { name: "Reply to Claude…" });
    fireEvent.change(input, { target: { value: "/de" } });
    const option = await screen.findByRole("option", { name: /\/deploy/ });
    expect(option.textContent).toContain("Deploy an app from this sandbox to a Tesseract server container");
    expect(option.textContent).toContain("skill");
    expect(screen.queryByRole("option", { name: /\/send-file/ })).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    expect((input as HTMLTextAreaElement).value).toBe("/deploy ");
  });

  it("suggests /clear and starts a new chat in the same project, keeping this one", async () => {
    renderWithAgents({ runId: conversationDoneRun.id });
    await typeClear();
    fireEvent.click(screen.getByRole("button", { name: "Start new chat" }));
    const probe = await screen.findByText(/^new chat/);
    expect(probe.textContent).toContain('"new":true');
    if (conversationDoneRun.projectId) expect(probe.textContent).toContain(`"projectId":"${conversationDoneRun.projectId}"`);
    expect(useToastStore.getState().queue.some((toast) => toast.message.startsWith("Deleted "))).toBe(false);
  });

  it("/clear can delete the chat it leaves", async () => {
    renderWithAgents({ runId: conversationDoneRun.id });
    await typeClear();
    fireEvent.click(screen.getByRole("button", { name: "This chat" }));
    fireEvent.click(await screen.findByRole("option", { name: "Delete it" }));
    fireEvent.click(screen.getByRole("button", { name: "Start new chat" }));
    expect(await screen.findByText(/^new chat/)).toBeTruthy();
    const messages = () => useToastStore.getState().queue.map((toast) => toast.message);
    expect(messages().some((message) => message.startsWith("Deleted "))).toBe(true);
  });

  it("stops a running run after confirmation", async () => {
    const onRunChanged = vi.fn();
    renderView({ runId: conversationRunningRun.id, run: conversationRunningRun, onRunChanged });
    fireEvent.click(await screen.findByRole("button", { name: "Stop" }));
    fireEvent.click(await screen.findByRole("button", { name: "Stop run" }));
    await waitFor(() => expect(onRunChanged).toHaveBeenCalledWith(expect.objectContaining({ state: "cancelled" })));
    expect(await screen.findByText(/^Cancelled in/)).toBeTruthy();
  });

  it("shows the load error with a retry", async () => {
    renderView({ runId: "run_missing" });
    expect(await screen.findByText("Couldn't load this conversation")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("forwards manage actions and renders the sync slot", async () => {
    const onManage = vi.fn();
    const renderSync = vi.fn(() => <span>sync-slot</span>);
    renderView({ runId: conversationDoneRun.id, onManage, renderSync, compact: true });
    await screen.findByText(/^Done in/);
    expect(screen.getByText("sync-slot")).toBeTruthy();
    expect(renderSync).toHaveBeenLastCalledWith(expect.objectContaining({ projectId: "tesseract", compact: true, running: false }));
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(onManage).toHaveBeenCalledWith("archive", expect.objectContaining({ id: conversationDoneRun.id }));
  });
});
