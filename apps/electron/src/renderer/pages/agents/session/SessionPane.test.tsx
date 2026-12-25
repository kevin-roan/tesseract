import { fireEvent, screen, waitFor } from "@testing-library/react";
import { routePatterns, type AgentRun, type ClaudeSession, type SessionMessages, type StartAgentRun } from "@tesseract/protocol";
import { sampleClaudeSession } from "@tesseract/protocol/fixtures";
import { MotionGlobalConfig } from "motion/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAgentsUi, useAgentsUi } from "../../../features/agents/store";
import { conversationDoneRun } from "../../../fixtures/agents-conversation/data";
import { httpFixtures } from "../../../fixtures/registry";
import type { HttpFixtureRoute } from "../../../fixtures/types";
import { renderRoutes } from "../../../test/render";
import { ConversationView } from "../conversation";
import { SessionPane } from "./SessionPane";

const session: ClaudeSession = {
  ...sampleClaudeSession,
  sessionId: "outside-1",
  title: "build the privacy policy url",
  projectId: null,
  agentRunId: null,
  terminalId: null,
  active: false,
};

const said: SessionMessages = {
  sessionId: session.sessionId,
  truncated: false,
  messages: [
    { id: "u1", role: "user", text: "Please build the page", tools: [], at: "2026-12-24T10:00:00.000Z" },
    { id: "a1", role: "assistant", text: "", tools: ["Bash: git show"], at: "2026-12-24T10:00:01.000Z" },
    { id: "a2", role: "assistant", text: "", tools: ["Write: page.tsx"], at: "2026-12-24T10:00:03.000Z" },
    { id: "a3", role: "assistant", text: "The page is ready.", tools: [], at: "2026-12-24T10:00:04.000Z" },
    { id: "u2", role: "user", text: "Said after resuming", tools: [], at: "2026-12-24T12:00:01.000Z" },
  ],
};

const resumed: AgentRun = {
  ...conversationDoneRun,
  id: "run_resumed",
  sessionId: session.sessionId,
  resumedSessionId: session.sessionId,
  prompt: "Now link it",
  startedAt: "2026-12-24T12:00:00.000Z",
};

describe("a chat started outside Tesseract", () => {
  const starts: StartAgentRun[] = [];
  let added: HttpFixtureRoute[] = [];
  let runs: AgentRun[] = [];
  const skip = MotionGlobalConfig.skipAnimations;
  beforeAll(() => {
    MotionGlobalConfig.skipAnimations = true;
  });
  afterAll(() => {
    MotionGlobalConfig.skipAnimations = skip;
  });
  beforeEach(() => {
    resetAgentsUi();
    starts.length = 0;
    runs = [];
    added = [
      { method: "GET", path: routePatterns.rest.sessionMessages, respond: () => said },
      { method: "GET", path: routePatterns.rest.agentRuns, respond: () => runs },
      { method: "GET", path: routePatterns.rest.agentRun, respond: () => ({ ...resumed, events: [] }) },
      {
        method: "POST",
        path: routePatterns.rest.agentRuns,
        respond: ({ body }) => {
          starts.push(body as StartAgentRun);
          return { ...resumed, state: "running" };
        },
      },
    ];
    httpFixtures.unshift(...added);
  });
  afterEach(() => {
    httpFixtures.splice(0, added.length);
  });

  const show = () => renderRoutes([{ path: "/", element: <SessionPane session={session} compact={false} /> }], "/");

  it("reads like any other chat, with the work folded away", async () => {
    show();
    expect(await screen.findByText("Please build the page")).toBeTruthy();
    expect(screen.getByText("The page is ready.")).toBeTruthy();
    expect(screen.queryByText("git show")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show steps" }));
    expect(screen.getByText("git show")).toBeTruthy();
    expect(screen.getByText("page.tsx")).toBeTruthy();
  });

  it("continues the same session when replying", async () => {
    show();
    await screen.findByText("The page is ready.");
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Now link it" } });
    fireEvent.keyDown(input, { key: "Enter" });
    const keep = await Promise.race([
      screen.findByRole("button", { name: /^Keep on/ }).catch(() => null),
      waitFor(() => expect(starts).toHaveLength(1)).then(() => null),
    ]);
    if (keep) fireEvent.click(keep);
    await waitFor(() => expect(useAgentsUi.getState()).toMatchObject({ view: "conversation", selectedRunId: "run_resumed" }));
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ prompt: "Now link it", resumeSessionId: "outside-1", agent: "claude" });
  });

  it("opens the run instead once the chat has one", async () => {
    runs = [resumed];
    show();
    await waitFor(() => expect(useAgentsUi.getState().selectedRunId).toBe("run_resumed"));
  });

  it("keeps the earlier messages above the runs that continue it", async () => {
    renderRoutes([{ path: "/", element: <ConversationView runId={resumed.id} run={resumed} runs={[resumed]} names={{}} onSelectRun={vi.fn()} /> }], "/");
    expect(await screen.findByText("The page is ready.")).toBeTruthy();
    expect(screen.getAllByText("Now link it").length).toBeGreaterThan(0);
    expect(screen.queryByText("Said after resuming")).toBeNull();
  });
});
