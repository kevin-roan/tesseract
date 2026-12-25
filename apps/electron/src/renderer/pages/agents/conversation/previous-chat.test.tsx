import { fireEvent, screen, waitFor } from "@testing-library/react";
import { routePatterns, type AgentRun, type AgentRunEvent } from "@tesseract/protocol";
import { MotionGlobalConfig } from "motion/react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { usePreviousChats } from "../../../features/agents/previous-chat-store";
import { conversationCancelledRun, conversationDoneRun, conversationPreviousRun } from "../../../fixtures/agents-conversation/data";
import { httpFixtures } from "../../../fixtures/registry";
import { renderRoutes } from "../../../test/render";
import { ConversationView } from "./ConversationView";

describe("previous chat recovery and expansion", () => {
  const skip = MotionGlobalConfig.skipAnimations;
  let fixtures = 0;

  beforeAll(() => {
    MotionGlobalConfig.skipAnimations = true;
  });

  afterAll(() => {
    MotionGlobalConfig.skipAnimations = skip;
  });

  beforeEach(() => {
    usePreviousChats.setState({ byRun: {} });
  });

  afterEach(() => {
    httpFixtures.splice(0, fixtures);
    fixtures = 0;
  });

  function install(routes: typeof httpFixtures) {
    httpFixtures.unshift(...routes);
    fixtures = routes.length;
  }

  function show(run: AgentRun, runs: readonly AgentRun[] = [run]) {
    const onSelectRun = vi.fn();
    const view = renderRoutes(
      [{ path: "/", element: <ConversationView runId={run.id} run={run} runs={runs} names={{ tesseract: "tesseract" }} onSelectRun={onSelectRun} /> }],
      "/",
    );
    return Object.assign(onSelectRun, { unmount: view.unmount });
  }

  it("recovers an archived or older earlier run via full run lists and links to it", async () => {
    const archivedEarlier: AgentRun = {
      ...conversationPreviousRun,
      id: "run_old_1",
      sessionId: "sess_old",
      prompt: "Original archived prompt",
      result: "Original archived reply",
      startedAt: "2026-09-01T10:00:00.000Z",
      endedAt: "2026-09-01T10:01:00.000Z",
      archivedAt: "2026-09-02T10:00:00.000Z",
    };
    const followUp: AgentRun = {
      ...conversationDoneRun,
      id: "run_new_2",
      sessionId: "sess_new",
      resumedSessionId: "sess_old",
      prompt: "Follow-up after session id change",
      startedAt: "2026-09-03T10:00:00.000Z",
      endedAt: "2026-09-03T10:01:00.000Z",
    };
    install([
      {
        method: "GET",
        path: routePatterns.rest.agentRuns,
        respond: ({ query }) => (query.get("archived") === "true" && query.get("all") === "true" ? [archivedEarlier] : [followUp]),
      },
      {
        method: "GET",
        path: routePatterns.rest.agentRun,
        respond: ({ params }) => ({ ...(params[0] === archivedEarlier.id ? archivedEarlier : followUp), events: [] }),
      },
    ]);

    const onSelectRun = show(followUp, [followUp]);
    expect(await screen.findByText("Original archived prompt")).toBeTruthy();
    expect(screen.getByText("Original archived reply")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open turn" }));
    expect(onSelectRun).toHaveBeenCalledWith(archivedEarlier.id);
  });

  it("recovers a missing forkedFromRunId and makes the header origin clickable", async () => {
    const fork: AgentRun = {
      ...conversationDoneRun,
      id: "run_fork_missing_origin",
      sessionId: "sess_fork_x",
      forkedFromRunId: conversationPreviousRun.id,
      forkedFromSessionId: conversationPreviousRun.sessionId,
      startedAt: new Date(Date.parse(conversationPreviousRun.startedAt) + 60_000).toISOString(),
    };
    install([
      {
        method: "GET",
        path: routePatterns.rest.agentRun,
        respond: ({ params }) => ({ ...(params[0] === conversationPreviousRun.id ? conversationPreviousRun : fork), events: [] }),
      },
    ]);

    const onSelectRun = show(fork, [fork]);
    expect(await screen.findByText(conversationPreviousRun.prompt)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /^Forked from/ }));
    expect(onSelectRun).toHaveBeenCalledWith(conversationPreviousRun.id);
  });

  it("links and expands the previous chat after /clear", async () => {
    const fresh: AgentRun = {
      ...conversationDoneRun,
      id: "run_after_clear",
      sessionId: "sess_fresh",
      resumedSessionId: null,
      prompt: "Fresh prompt after clear",
      result: "Fresh reply",
      startedAt: new Date(Date.parse(conversationDoneRun.startedAt) + 120_000).toISOString(),
    };
    const previousEvents: AgentRunEvent[] = [
      { kind: "text", seq: 1, ts: conversationDoneRun.startedAt, text: "Detailed previous answer" },
    ];
    install([
      {
        method: "POST",
        path: routePatterns.rest.agentRuns,
        respond: () => fresh,
      },
      {
        method: "GET",
        path: routePatterns.rest.agentRun,
        respond: ({ params }) => {
          if (params[0] === conversationDoneRun.id) return { ...conversationDoneRun, events: previousEvents };
          return { ...fresh, events: [] };
        },
      },
    ]);

    const onSelectRun = show(conversationDoneRun, [conversationPreviousRun, conversationDoneRun]);
    await screen.findByText(/^Done in/);
    fireEvent.click(screen.getByRole("button", { name: "Clear chat" }));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: fresh.prompt } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(onSelectRun).toHaveBeenCalledWith(fresh.id));
    expect(usePreviousChats.getState().byRun[fresh.id]).toBe(conversationDoneRun.id);
    onSelectRun.unmount();

    const onOpenFresh = show(fresh, [conversationPreviousRun, conversationDoneRun, fresh]);
    const expandButton = await screen.findByRole("button", { name: /yes write this down to artiftecutre/ });
    expect(expandButton.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Open previous chat" }));
    expect(onOpenFresh).toHaveBeenCalledWith(conversationDoneRun.id);
    fireEvent.click(expandButton);
    expect(await screen.findByText("Detailed previous answer")).toBeTruthy();
    expect(screen.getByText(conversationPreviousRun.prompt)).toBeTruthy();
  });

  it("links Edit and rerun of a follow-up to the turn before it, but not for a first turn", async () => {
    const rerunFollowUp: AgentRun = {
      ...conversationDoneRun,
      id: "run_rerun_2",
      sessionId: "sess_rerun_2",
      resumedSessionId: null,
      prompt: "Retried prompt",
    };
    const stoppedFollowUp: AgentRun = {
      ...conversationCancelledRun,
      id: "run_stopped_2",
      sessionId: conversationPreviousRun.sessionId,
      resumedSessionId: conversationPreviousRun.sessionId,
      startedAt: new Date(Date.parse(conversationPreviousRun.startedAt) + 60_000).toISOString(),
    };
    install([
      { method: "POST", path: routePatterns.rest.agentRuns, respond: () => rerunFollowUp },
      { method: "POST", path: routePatterns.rest.agentRunsArchive, respond: () => ({ count: 1 }) },
      {
        method: "GET",
        path: routePatterns.rest.agentRun,
        respond: ({ params }) => ({ ...(params[0] === stoppedFollowUp.id ? stoppedFollowUp : conversationCancelledRun), events: [] }),
      },
    ]);

    const selectFollowUp = show(stoppedFollowUp, [conversationPreviousRun, stoppedFollowUp]);
    fireEvent.click(await screen.findByRole("button", { name: "Edit and rerun" }));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Retried prompt" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(selectFollowUp).toHaveBeenCalledWith(rerunFollowUp.id));
    expect(usePreviousChats.getState().byRun[rerunFollowUp.id]).toBe(conversationPreviousRun.id);
    selectFollowUp.unmount();

    usePreviousChats.setState({ byRun: {} });
    const selectFirst = show(conversationCancelledRun, [conversationCancelledRun]);
    fireEvent.click(await screen.findByRole("button", { name: "Edit and rerun" }));
    const firstInput = screen.getByRole("textbox");
    fireEvent.change(firstInput, { target: { value: "Retried prompt" } });
    fireEvent.keyDown(firstInput, { key: "Enter" });
    await waitFor(() => expect(selectFirst).toHaveBeenCalledWith(rerunFollowUp.id));
    expect(usePreviousChats.getState().byRun[rerunFollowUp.id]).toBeUndefined();
  });
});
