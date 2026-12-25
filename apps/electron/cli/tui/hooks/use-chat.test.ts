import { describe, expect, it } from "vitest";
import type { AgentRun, AgentRunDetail, SessionMessage } from "@tesseract/protocol";
import { DEFAULT_CLI_PREFS } from "../constants";
import type { KeyEvent } from "../types";
import {
  appendEventToTurns,
  buildSessionTurnsFromMessages,
  buildSessionTurnsFromRuns,
  buildSlashSuggestions,
  canForkActiveChat,
  createChatState,
  createQuestionState,
  extractFileRefs,
  formatIncognito,
  handleQuestionKey,
  upsertRunIntoTurns,
} from "./use-chat";

function makeRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    id: "run_1",
    projectId: "retail-app",
    prompt: "Explain northwind",
    title: "Northwind overview",
    mode: "plan",
    agent: "claude",
    providerId: "claude",
    model: "sonnet",
    effort: "medium",
    attachments: [],
    sessionId: "sess_1",
    claudeAccountId: null,
    state: "succeeded",
    startedAt: "2026-12-25T10:00:00.000Z",
    endedAt: "2026-12-25T10:00:05.000Z",
    usage: {
      inputTokens: 100,
      outputTokens: 50,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      totalTokens: 150,
    },
    result: "Done.",
    error: null,
    archivedAt: null,
    ...overrides,
  };
}

function key(overrides: Partial<KeyEvent> & { name: string }): KeyEvent {
  return {
    raw: overrides.raw ?? (overrides.name.length === 1 ? overrides.name : ""),
    name: overrides.name,
    ctrl: overrides.ctrl ?? false,
    alt: overrides.alt ?? false,
    shift: overrides.shift ?? false,
    meta: overrides.meta ?? false,
  };
}

describe("use-chat", () => {
  it("builds turns from session messages and agent runs", () => {
    const messages: SessionMessage[] = [
      { id: "m1", role: "user", text: "Hi", tools: [], at: "2026-12-25T10:00:00.000Z" },
      { id: "m2", role: "assistant", text: "Hello", tools: ["Bash: ls -la"], at: "2026-12-25T10:00:01.000Z" },
    ];
    const msgTurns = buildSessionTurnsFromMessages("sess_1", messages);
    expect(msgTurns).toHaveLength(2);
    expect(msgTurns[1]?.events[0]).toMatchObject({ kind: "tool_use", tool: "Bash", summary: "ls -la" });

    const runs: AgentRunDetail[] = [
      {
        ...makeRun(),
        events: [
          { kind: "text", seq: 0, ts: "2026-12-25T10:00:01.000Z", text: "Part 1 " },
          { kind: "text", seq: 1, ts: "2026-12-25T10:00:02.000Z", text: "Part 2" },
        ],
      },
    ];
    const runTurns = buildSessionTurnsFromRuns(runs);
    expect(runTurns).toHaveLength(2);
    expect(runTurns[0]?.role).toBe("user");
    expect(runTurns[1]?.tokens).toBe(150);
    expect(runTurns[1]?.durationMs).toBe(5000);
  });

  it("upserts runs and deduplicates appended events by seq", () => {
    let turns = upsertRunIntoTurns([], makeRun({ state: "running", result: null, endedAt: null }));
    expect(turns).toHaveLength(2);
    turns = appendEventToTurns(turns, "run_1", { kind: "text", seq: 0, ts: "2026-12-25T10:00:01.000Z", text: "Hello " });
    turns = appendEventToTurns(turns, "run_1", { kind: "text", seq: 0, ts: "2026-12-25T10:00:01.000Z", text: "DUP" });
    turns = appendEventToTurns(turns, "run_1", { kind: "text", seq: 1, ts: "2026-12-25T10:00:02.000Z", text: "world" });
    expect(turns[1]?.events).toHaveLength(2);
    expect(turns[1]?.text).toBe("Hello world");

    turns = upsertRunIntoTurns(turns, makeRun({ state: "succeeded", result: "Final reply" }));
    expect(turns[1]?.state).toBe("succeeded");
    expect(turns[1]?.text).toBe("Final reply");
  });

  it("handles AskUserQuestion multi-tab selection, Other input, submit, and skip", () => {
    const run = makeRun({
      state: "running",
      pendingQuestion: {
        id: "q_1",
        questions: [
          {
            question: "Pick target",
            header: "Target",
            multiSelect: false,
            options: [
              { label: "web", description: "Web app" },
              { label: "mobile", description: "Mobile app" },
            ],
          },
          {
            question: "Pick extras",
            header: "Extras",
            multiSelect: true,
            options: [
              { label: "tests", description: "Unit tests" },
              { label: "docs", description: "Docs" },
            ],
          },
        ],
      },
    });

    let qState = createQuestionState(run)!;
    expect(qState).not.toBeNull();

    const skip = handleQuestionKey(qState, key({ name: "escape" }));
    expect(skip.submit).toBeNull();

    qState = handleQuestionKey(qState, key({ name: "down" })).state;
    qState = handleQuestionKey(qState, key({ name: "return" })).state;
    expect(qState.tabIndex).toBe(1);
    expect(qState.drafts[0]?.selected).toEqual(["mobile"]);

    qState = handleQuestionKey(qState, key({ name: "o", raw: "o" })).state;
    expect(qState.typingOther).toBe(true);
    qState = handleQuestionKey(qState, key({ name: "c", raw: "c" })).state;
    qState = handleQuestionKey(qState, key({ name: "i", raw: "i" })).state;
    const submitted = handleQuestionKey(qState, key({ name: "return" }));
    expect(submitted.submit).toEqual([["mobile"], ["ci"]]);
  });

  it("supports fork checks, incognito masking, slash suggestions, and file ref extraction", () => {
    const base = createChatState(DEFAULT_CLI_PREFS, { agent: "claude" });
    const withRun = {
      ...base,
      sessionId: "sess_1",
      runs: [makeRun()],
      turns: buildSessionTurnsFromRuns([{ ...makeRun(), events: [] }]),
    };
    expect(canForkActiveChat(withRun)).toEqual({ allowed: true, mode: "turn", lastRunId: "run_1" });
    expect(canForkActiveChat({ ...withRun, agent: "codex" })).toEqual({ allowed: true, mode: "chat", lastRunId: "run_1" });
    expect(canForkActiveChat({ ...withRun, agent: "cursor" })).toEqual({ allowed: true, mode: "chat", lastRunId: "run_1" });
    expect(canForkActiveChat({ ...withRun, agent: "antigravity" })).toEqual({ allowed: true, mode: "chat", lastRunId: "run_1" });

    expect(formatIncognito("northwind", false)).toBe("northwind");
    expect(formatIncognito("northwind", true)).toBe("••••");
    expect(formatIncognito("home/northwind/retail-app", true)).toBe("••••/••••/••••");

    const slash = buildSlashSuggestions("dep", [
      { name: "deploy", description: "Deploy retail-app", kind: "command", source: "project" },
    ]);
    expect(slash.some((item) => item.label === "/deploy")).toBe(true);

    expect(extractFileRefs("Fix @src/index.ts and @apps/mobile/App.tsx; ignore user@example.com and dup @src/index.ts.")).toEqual([
      "src/index.ts",
      "apps/mobile/App.tsx",
    ]);
  });
});
