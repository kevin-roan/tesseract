import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { routePatterns, type AgentRun, type StartAgentRun } from "@tesseract/protocol";
import { MotionGlobalConfig } from "motion/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runKeyCommand } from "../../../app/shortcuts/command-bus";
import { CONVERSATION_RUNS, conversationCancelledRun, conversationDoneRun, conversationPreviousRun, conversationRunningRun } from "../../../fixtures/agents-conversation/data";
import { httpFixtures } from "../../../fixtures/registry";
import { renderRoutes } from "../../../test/render";
import { ConversationView } from "./ConversationView";

const NOTICE = /^New chat forked from here/;
const working: AgentRun = { ...conversationRunningRun, id: "run_working", projectId: conversationDoneRun.projectId, sessionId: conversationDoneRun.sessionId, claudeAccountId: "claude-work" };

describe("forking a chat", () => {
  const starts: StartAgentRun[] = [];
  const others: string[] = [];
  let served: readonly AgentRun[] = [];
  const skip = MotionGlobalConfig.skipAnimations;
  let fixtures = 0;
  beforeAll(() => {
    MotionGlobalConfig.skipAnimations = true;
  });
  afterAll(() => {
    MotionGlobalConfig.skipAnimations = skip;
  });
  beforeEach(() => {
    starts.length = 0;
    others.length = 0;
    const note = (name: string) => () => {
      others.push(name);
      return { count: 1 };
    };
    const added = [
      {
        method: "GET" as const,
        path: routePatterns.rest.agentRun,
        respond: ({ params }: { params: readonly string[] }) => ({ ...served.find(({ id }) => id === params[0]), events: [] }),
      },
      {
        method: "POST" as const,
        path: routePatterns.rest.agentRuns,
        respond: ({ body }: { body?: unknown }) => {
          starts.push(body as StartAgentRun);
          return { ...conversationDoneRun, id: "run_fork", state: "running" as const, sessionId: null };
        },
      },
      { method: "POST" as const, path: routePatterns.rest.agentRunsArchive, respond: note("archive") },
      { method: "DELETE" as const, path: routePatterns.rest.agentRun, respond: note("cancel") },
    ];
    fixtures = added.length;
    httpFixtures.unshift(...added);
  });
  afterEach(() => {
    httpFixtures.splice(0, fixtures);
  });

  const show = (run: AgentRun, runs: readonly AgentRun[] = CONVERSATION_RUNS) => {
    const onSelectRun = vi.fn();
    served = runs;
    renderRoutes([{ path: "/", element: <ConversationView runId={run.id} run={run} runs={runs} names={{}} onSelectRun={onSelectRun} /> }], "/");
    return onSelectRun;
  };
  const send = (text: string) => {
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: "Enter" });
  };
  const forkButtons = () => screen.findAllByRole("button", { name: "Fork chat from here" });

  it("starts a new chat from an earlier turn while the newest one works, leaving the original alone", async () => {
    const onSelectRun = show(working, [conversationPreviousRun, conversationDoneRun, working]);
    await screen.findByText("Working");
    const buttons = await forkButtons();
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[0]!);
    expect(await screen.findByText(NOTICE)).toBeTruthy();
    expect(screen.queryByText(conversationDoneRun.prompt)).toBeNull();
    expect(screen.queryByText(working.prompt)).toBeNull();
    expect(screen.getAllByText(conversationPreviousRun.prompt).length).toBeGreaterThan(0);
    expect(document.activeElement).toBe(screen.getByRole("textbox"));
    expect(starts).toEqual([]);

    send("Try it another way");
    fireEvent.click(await screen.findByRole("button", { name: "Keep on claude-work" }));
    await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith("run_fork"));
    expect(starts).toHaveLength(1);
    expect(starts[0]).toMatchObject({ prompt: "Try it another way", fork: { runId: conversationPreviousRun.id }, projectId: "tesseract" });
    expect(starts[0]!.resumeSessionId).toBeUndefined();
    expect(others).toEqual([]);
  });

  it("goes back to the chat on cancel", async () => {
    show(conversationDoneRun);
    await screen.findByText(/^Done in/);
    act(() => void runKeyCommand("chatFork"));
    const notice = await screen.findByText(NOTICE);
    expect(screen.queryByRole("button", { name: "Archive" })).toBeNull();
    fireEvent.click(within(notice.closest("[role]")?.parentElement ?? document.body).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText(NOTICE)).toBeNull());
    expect(screen.getByRole("button", { name: "Archive" })).toBeTruthy();
  });

  it("offers it in the menu", async () => {
    show(conversationDoneRun);
    await screen.findByText(/^Done in/);
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Fork chat" }));
    expect(await screen.findByText(NOTICE)).toBeTruthy();
  });

  it("hides it for runs of a controller that cannot fork", async () => {
    const { forkedFromSessionId: _unsupported, ...old } = conversationCancelledRun;
    show(old, [old]);
    await screen.findAllByText(old.prompt);
    expect(screen.queryByRole("button", { name: "Fork chat from here" })).toBeNull();
  });

  it("forks again when the fork's stopped first turn is edited and rerun", async () => {
    const stopped: AgentRun = { ...conversationCancelledRun, sessionId: null, forkedFromRunId: conversationDoneRun.id, forkedFromSessionId: conversationDoneRun.sessionId };
    const onSelectRun = show(stopped, [conversationPreviousRun, conversationDoneRun, stopped]);
    expect((await screen.findAllByText(conversationDoneRun.prompt)).length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole("button", { name: "Edit and rerun" }));
    send("Once more");
    await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith("run_fork"));
    expect(starts[0]).toMatchObject({ prompt: "Once more", fork: { runId: conversationDoneRun.id } });
  });

  it("links a fork to its original", async () => {
    const fork: AgentRun = { ...conversationCancelledRun, forkedFromRunId: conversationPreviousRun.id, forkedFromSessionId: conversationPreviousRun.sessionId };
    const onSelectRun = show(fork, [conversationPreviousRun, conversationDoneRun, fork]);
    fireEvent.click(await screen.findByRole("button", { name: /^Forked from/ }));
    expect(onSelectRun).toHaveBeenCalledWith(conversationDoneRun.id);
  });

  it("still marks a fork whose original is not in the list", async () => {
    const fork: AgentRun = { ...conversationCancelledRun, forkedFromRunId: null, forkedFromSessionId: "gone" };
    show(fork, [fork]);
    expect(await screen.findByText("another chat")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Forked from/ })).toBeNull();
  });
});
