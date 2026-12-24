import type { AgentRun } from "@tesseract/protocol";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runKeyCommand } from "../../app/shortcuts/command-bus";
import { resetAgentsUi, useAgentsUi } from "../../features/agents/store";
import { chatRunId } from "../sidebar-model";
import { useChatSwitching } from "./use-chat-switching";

/** Inside the default chat history, so none is filtered out. */
const HOUR = new Date(Date.now() - 3_600_000).toISOString().slice(0, 13);
const run = (id: string, minute: number, patch: Partial<AgentRun> = {}): AgentRun => ({
  ...sampleAgentRun,
  id,
  sessionId: `session-${id}`,
  state: "succeeded",
  archivedAt: null,
  startedAt: `${HOUR}:0${minute}:00.000Z`,
  endedAt: `${HOUR}:0${minute}:30.000Z`,
  ...patch,
});
const RUNS = [run("old", 1), run("turn-1", 2, { sessionId: "talk" }), run("turn-2", 5, { sessionId: "talk" }), run("busy", 0, { state: "running", endedAt: null }), run("gone", 6, { archivedAt: "2026-01-01T11:00:00.000Z" })];

vi.mock("../../features/projects/hooks/use-workspace", () => ({ useWorkspaceRuns: () => RUNS }));

describe("useChatSwitching", () => {
  beforeEach(resetAgentsUi);
  afterEach(resetAgentsUi);

  it("follows the sidebar order (busy, turn-2, old) and wraps around", () => {
    const open = vi.fn((id: string) => useAgentsUi.getState().select(id));
    renderHook(() => useChatSwitching(open));
    for (const id of ["chatNext", "chatNext", "chatNext", "chatNext", "chatPrevious"] as const) runKeyCommand(id);
    expect(open.mock.calls.flat()).toEqual(["busy", "turn-2", "old", "busy", "old"]);
  });

  it("counts from the chat an earlier turn belongs to", () => {
    const open = vi.fn();
    renderHook(() => useChatSwitching(open));
    useAgentsUi.getState().select("turn-1");
    runKeyCommand("chatNext");
    expect(open).toHaveBeenCalledWith("old");
    expect(chatRunId(RUNS, "unknown")).toBe("unknown");
  });

  it("jumps by position and ignores positions past the end", () => {
    const open = vi.fn();
    renderHook(() => useChatSwitching(open));
    runKeyCommand("chatJump2");
    runKeyCommand("chatJump9");
    expect(open.mock.calls).toEqual([["turn-2"]]);
  });
});
