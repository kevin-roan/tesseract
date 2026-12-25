import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { useState } from "react";
import { routePatterns, type AgentRun, type ProviderSettings, type StartAgentRun } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CONVERSATION_RUNS, conversationDoneRun, conversationRunningRun } from "../../../fixtures/agents-conversation/data";
import { httpFixtures } from "../../../fixtures/registry";
import { useLocation } from "react-router";
import { useToastStore } from "../../../components/Toast";
import { renderRoutes } from "../../../test/render";
import { useGlobalShortcuts, useResolvedBindings } from "../../../app/shortcuts";
import { ConversationView } from "./ConversationView";
import type { ConversationViewProps } from "./types";

function Shortcuts() {
  useGlobalShortcuts(useResolvedBindings(), {});
  return null;
}

function renderView(props: Partial<ConversationViewProps> & { runId: string }) {
  const onSelectRun = vi.fn();
  let shown = props;
  let refresh = () => {};
  function View() {
    const [, setVersion] = useState(0);
    refresh = () => setVersion((version) => version + 1);
    return <ConversationView runs={CONVERSATION_RUNS} names={{ tesseract: "tesseract" }} onSelectRun={onSelectRun} {...shown} />;
  }
  const element = (
    <>
      <Shortcuts />
      <View />
    </>
  );
  const view = renderRoutes([{ path: "/", element }], "/");
  const rerenderView = (next: typeof props) =>
    act(() => {
      shown = next;
      refresh();
    });
  return { ...view, onSelectRun, rerenderView };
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
  const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" });
  fireEvent.change(input, { target: { value: "/cl" } });
  expect(await screen.findByRole("option", { name: /\/clear/ })).toBeTruthy();
  fireEvent.keyDown(input, { key: "Enter" });
  expect((input as HTMLTextAreaElement).value).toBe("/clear ");
  fireEvent.keyDown(input, { key: "Enter" });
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
    expect(await screen.findByRole("button", { name: /^Read · / })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Stop this run" })).toBeTruthy();
    expect(screen.queryByText("Replies send when Claude finishes.")).toBeNull();
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
    const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }) as HTMLTextAreaElement;
    expect(input.readOnly).toBe(false);
  });

  it("marks the open chat as soon as the needs-me chip is clicked", async () => {
    const run: AgentRun = { ...conversationDoneRun, needsMe: false };
    const bodies: unknown[] = [];
    const routes = [
      { method: "GET" as const, path: routePatterns.rest.agentRun, respond: () => ({ ...run, events: [] }) },
      {
        method: "POST" as const,
        path: routePatterns.rest.agentRunNeedsMe,
        respond: ({ body }: { body?: unknown }) => {
          bodies.push(body);
          return { ...run, needsMe: true };
        },
      },
    ];
    httpFixtures.unshift(...routes);
    try {
      renderView({ runId: run.id, run, runs: [run] });
      await screen.findByText(/^Done in/);
      expect(screen.queryByRole("button", { name: "Needs me" })).toBeNull();
      const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" });
      fireEvent.change(input, { target: { value: "one more thing" } });
      fireEvent.click(screen.getByRole("button", { name: "Needs me" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Needs me" }).getAttribute("aria-pressed")).toBe("true"));
      expect(bodies).toEqual([{ needsMe: true }]);
    } finally {
      httpFixtures.splice(0, routes.length);
    }
  });

  it("counts down to the reset of a usage limit and follows the chat once it continues", async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const run: AgentRun = { ...conversationDoneRun, state: "failed", error: "You've hit your 5-hour limit", limitResetsAt: at, autoResumeAt: at };
    let current = run;
    const bodies: unknown[] = [];
    const routes = [
      { method: "GET" as const, path: routePatterns.rest.agentRun, respond: () => ({ ...current, events: [] }) },
      {
        method: "POST" as const,
        path: routePatterns.rest.agentRunAutoResume,
        respond: ({ body }: { body?: unknown }) => {
          bodies.push(body);
          current = { ...run, autoResumeAt: (body as { enabled: boolean }).enabled ? at : null };
          return current;
        },
      },
    ];
    httpFixtures.unshift(...routes);
    try {
      const { onSelectRun, rerenderView } = renderView({ runId: run.id, run, runs: [run] });
      expect(await screen.findByText(/^Usage limit reached\. This chat continues by itself at .+, in (59m|1h)/)).toBeTruthy();
      fireEvent.click(await screen.findByRole("button", { name: "Don't continue" }));
      fireEvent.click(await screen.findByRole("button", { name: "Continue automatically" }));
      await screen.findByRole("button", { name: "Don't continue" });
      expect(bodies).toEqual([{ enabled: false }, { enabled: true }]);
      expect(onSelectRun).not.toHaveBeenCalled();

      const next: AgentRun = { ...run, id: "run_continued1", state: "running", error: null, limitResetsAt: null, autoResumeAt: null, resumedSessionId: run.sessionId, startedAt: at };
      rerenderView({ runId: run.id, run, runs: [next, run] });
      await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(next.id));
    } finally {
      httpFixtures.splice(0, routes.length);
    }
  });

  it("queues replies while the run works and removes one on request", async () => {
    const { onSelectRun } = renderView({ runId: conversationRunningRun.id, run: conversationRunningRun });
    await screen.findByText("Working");
    const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }) as HTMLTextAreaElement;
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
    const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" }) as HTMLTextAreaElement;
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
    const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" });
    fireEvent.change(input, { target: { value: "Now commit it" } });
    fireEvent.keyDown(input, { key: "Enter" });
    // The chat lives on claude-work while the selected account differs: keeping it there sends right away.
    fireEvent.click(await screen.findByRole("button", { name: "Keep on claude-work" }));
    await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(expect.stringMatching(/^run_/)));
  });

  it("asks before continuing a chat of another Claude account and copies it over", async () => {
    const { onSelectRun } = renderView({ runId: conversationDoneRun.id });
    await screen.findByText(/^Done in/);
    const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" });
    fireEvent.change(input, { target: { value: "Carry on" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText(/^Copy this chat to /)).toBeTruthy();
    expect(screen.getByText(/Claude receives this chat's history/)).toBeTruthy();
    expect(onSelectRun).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Copy chat" }));
    await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(expect.stringMatching(/^run_/)));
    expect(useToastStore.getState().queue.some((toast) => toast.message.startsWith("Chat copied to "))).toBe(true);
  });

  it("shows each Claude account's usage from the account menu", async () => {
    renderView({ runId: conversationDoneRun.id });
    await screen.findByText(/^Done in/);
    fireEvent.click(await screen.findByRole("button", { name: "Claude account for this project's chats" }));
    fireEvent.click(screen.getByRole("button", { name: "View usage of claude-work" }));
    expect(await screen.findByText("5-hour session")).toBeTruthy();
    expect(screen.getByText("18%")).toBeTruthy();
  });

  it("hints the sandbox's slash commands in the follow-up composer", async () => {
    renderView({ runId: conversationDoneRun.id });
    await screen.findByText(/^Done in/);
    const input = screen.getByRole("textbox", { name: "Ask anything. @ files, $ skills, / commands" });
    fireEvent.change(input, { target: { value: "/de" } });
    const option = await screen.findByRole("option", { name: /\/deploy/ });
    expect(option.textContent).toContain("Deploy an app from this sandbox to a Tesseract server container");
    expect(option.textContent).toContain("skill");
    expect(screen.queryByRole("option", { name: /\/send-file/ })).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    expect((input as HTMLTextAreaElement).value).toBe("/deploy ");
  });

  it("/clear empties the screen in place and keeps the chat in the list", async () => {
    const onSelectRun = vi.fn();
    renderWithAgents({ runId: conversationDoneRun.id, onSelectRun });
    expect(await screen.findByText(/^Done in/)).toBeTruthy();
    await typeClear();
    await waitFor(() => expect(screen.queryByText(/^Done in/)).toBeNull());
    expect(screen.queryByText(/^new chat/)).toBeNull();
    expect(onSelectRun).not.toHaveBeenCalled();
    expect(useToastStore.getState().queue.some((toast) => toast.message.startsWith("Deleted "))).toBe(false);
  });

  it("clears the chat with the button and keeps the draft", async () => {
    renderView({ runId: conversationDoneRun.id });
    await screen.findByText(/^Done in/);
    const input = screen.getByRole("textbox") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "Next topic" } });
    fireEvent.click(screen.getByRole("button", { name: "Clear chat" }));
    await waitFor(() => expect(screen.queryByText(/^Done in/)).toBeNull());
    expect(input.value).toBe("Next topic");
    expect(document.activeElement).toBe(input);
    expect((screen.getByRole("button", { name: "Clear chat" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("clears the chat with Alt+C, but not behind a dialog", async () => {
    renderView({ runId: conversationRunningRun.id, run: conversationRunningRun });
    await screen.findByText("Working");
    const press = () => fireEvent.keyDown(screen.getByRole("textbox", { hidden: true }), { key: "c", code: "KeyC", altKey: true });
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    await screen.findByRole("button", { name: "Stop run" });
    press();
    expect(screen.getByText("Working")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Keep running" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Stop run" })).toBeNull());
    press();
    expect(await screen.findByText(/^Chat cleared\./)).toBeTruthy();
  });

  it("keeps the working turn on screen when a running chat is cleared", async () => {
    const earlier = {
      ...conversationDoneRun,
      id: "run_conv_earlier",
      prompt: "An earlier question",
      projectId: conversationRunningRun.projectId,
      sessionId: conversationRunningRun.sessionId,
    };
    const run = { ...conversationRunningRun, resumeSessionId: earlier.sessionId };
    renderView({ runId: run.id, run, runs: [run, earlier] });
    await screen.findByText("Working");
    expect(screen.getAllByText("An earlier question").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Clear chat" }));
    await waitFor(() => expect(screen.queryByText("An earlier question")).toBeNull());
    expect(screen.getByText("Working")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Clear chat" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Show chat" }));
    expect((await screen.findAllByText("An earlier question")).length).toBeGreaterThan(0);
  });

  it("brings a cleared chat back", async () => {
    renderView({ runId: conversationDoneRun.id });
    await screen.findByText(/^Done in/);
    fireEvent.click(screen.getByRole("button", { name: "Clear chat" }));
    await waitFor(() => expect(screen.queryByText(/^Done in/)).toBeNull());
    fireEvent.click(await screen.findByRole("button", { name: "Show chat" }));
    expect(await screen.findByText(/^Done in/)).toBeTruthy();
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

  it("retries a failed run from the header and error notice", async () => {
    const failed: AgentRun = { ...conversationDoneRun, id: "run_failed_retry", state: "failed", error: "Quota reached" };
    const started: StartAgentRun[] = [];
    const routes = [
      { method: "GET" as const, path: routePatterns.rest.agentRun, respond: () => ({ ...failed, events: [] }) },
      {
        method: "POST" as const,
        path: routePatterns.rest.agentRuns,
        respond: ({ body }: { body?: unknown }) => {
          started.push(body as StartAgentRun);
          return { ...failed, id: `run_retried_${started.length}`, state: "running", error: null };
        },
      },
    ];
    httpFixtures.unshift(...routes);
    try {
      const { onSelectRun } = renderView({ runId: failed.id, run: failed, runs: [failed] });
      const buttons = await screen.findAllByRole("button", { name: "Retry" });
      expect(buttons).toHaveLength(2);
      fireEvent.click(buttons[0]!);
      await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith("run_retried_1"));
      expect(started[0]).toMatchObject({ prompt: failed.prompt, resumeSessionId: failed.sessionId, agent: failed.agent });

      const refreshed = await screen.findAllByRole("button", { name: "Retry" });
      fireEvent.click(refreshed[1]!);
      await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith("run_retried_2"));
    } finally {
      httpFixtures.splice(0, routes.length);
    }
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

  describe("provider", () => {
    const codexRun: AgentRun = { ...conversationDoneRun, id: "run_codex", agent: "codex", providerId: "codex-work", model: "gpt-6-sol", effort: "high", claudeAccountId: null };
    const starts: StartAgentRun[] = [];
    let routes = 0;

    function serve(settings: ProviderSettings) {
      const own = [
        { method: "GET" as const, path: routePatterns.rest.providers, respond: () => settings },
        { method: "GET" as const, path: routePatterns.rest.agentRun, respond: () => ({ ...codexRun, events: [] }) },
        {
          method: "POST" as const,
          path: routePatterns.rest.agentRuns,
          respond: ({ body }: { body: unknown }) => {
            starts.push(body as StartAgentRun);
            return { ...codexRun, id: "run_codex_2" };
          },
        },
      ];
      httpFixtures.unshift(...own);
      routes = own.length;
    }

    afterEach(() => {
      httpFixtures.splice(0, routes);
      routes = 0;
      starts.length = 0;
    });

    it("locks a follow-up to the run's provider and sends it", async () => {
      serve(sampleProviderSettings);
      const { onSelectRun } = renderView({ runId: codexRun.id, run: codexRun, runs: [codexRun] });
      const trigger = await screen.findByRole("button", { name: "Provider and model" });
      await waitFor(() => expect(trigger.textContent).toBe("Codex Work · GPT-6-Sol"));
      expect(screen.queryByRole("button", { name: "Switch to Claude CLI" })).toBeNull();
      fireEvent.click(trigger);
      const dialog = await screen.findByRole("dialog", { name: "Provider and model" });
      expect(dialog.querySelector("[aria-pressed]")).toBeNull();
      fireEvent.click(screen.getByRole("option", { name: "My model" }));
      const input = screen.getByRole("textbox");
      fireEvent.change(input, { target: { value: "Go on" } });
      fireEvent.keyDown(input, { key: "Enter" });
      await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith("run_codex_2"));
      expect(starts[0]).toMatchObject({ agent: "codex", providerId: "codex-work", model: "my-model", resumeSessionId: codexRun.sessionId });
      expect(starts[0]!.effort).toBeUndefined();
    });

    it("says so in the composer when that provider was turned off or removed", async () => {
      serve({ ...sampleProviderSettings, providers: sampleProviderSettings.providers.map((entry) => (entry.id === "codex-work" ? { ...entry, enabled: false } : entry)) });
      const view = renderView({ runId: codexRun.id, run: codexRun, runs: [codexRun] });
      expect(await screen.findByText("Codex Work is turned off")).toBeTruthy();
      expect((screen.getByRole("textbox") as HTMLTextAreaElement).readOnly).toBe(true);
      expect(screen.getByRole("button", { name: "Provider settings" })).toBeTruthy();
      view.unmount();
      httpFixtures.splice(0, routes);
      serve({ ...sampleProviderSettings, providers: sampleProviderSettings.providers.filter(({ id }) => id !== "codex-work") });
      renderView({ runId: codexRun.id, run: codexRun, runs: [codexRun] });
      expect(await screen.findByText("codex-work was removed")).toBeTruthy();
    });
  });
});
