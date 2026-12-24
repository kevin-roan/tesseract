import type { InboxItem } from "@tesseract/protocol";
import { sampleAgentRun, sampleClaudeSession, sampleInboxItem } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { ALL_INBOX_PROJECTS } from "./constants";
import { inboxButtonLabel } from "./labels";
import { chatTitleLookup, filterInbox, groupInbox, inboxDotTone, inboxProjectOptions, inboxTarget, markInboxRead } from "./model";

const item = (patch: Partial<InboxItem>): InboxItem => ({ ...sampleInboxItem, agentRunId: null, terminalId: null, sessionId: null, ...patch });
const READ = "2026-09-23T10:08:00.000Z";
const permission = item({ id: "inb_perm", kind: "permission", updatedAt: "2026-09-23T10:05:00.000Z" });
const question = item({ id: "inb_ask", kind: "needs_input", updatedAt: "2026-09-23T10:06:00.000Z" });
const finished = item({ id: "inb_done", kind: "completed", updatedAt: "2026-09-23T10:07:00.000Z" });
const old = item({ id: "inb_old", kind: "needs_input", readAt: READ });

describe("inbox model", () => {
  it("puts what waits on the user first, then unread, then earlier, newest first", () => {
    expect(groupInbox([old, permission, finished, question]).map((section) => [section.id, section.items.map(({ id }) => id)])).toEqual([
      ["attention", ["inb_ask", "inb_perm"]],
      ["unread", ["inb_done"]],
      ["earlier", ["inb_old"]],
    ]);
  });

  it("marks some or all items read and keeps the counts in step", () => {
    const inbox = { items: [permission, finished, old], unreadCount: 2, attentionCount: 1 };
    const one = markInboxRead(inbox, { ids: ["inb_perm", "inb_old"] }, "now");
    expect(one.items.map(({ readAt }) => readAt)).toEqual(["now", null, READ]);
    expect(one).toMatchObject({ unreadCount: 1, attentionCount: 0 });
    const all = markInboxRead(inbox, { all: true }, "now");
    expect(all.items.map(({ readAt }) => readAt)).toEqual(["now", "now", READ]);
    expect(all).toMatchObject({ unreadCount: 0, attentionCount: 0 });
  });

  it("offers a project filter only when there is a choice", () => {
    const beta = item({ projectId: "beta" });
    const alpha = item({ projectId: "alpha" });
    expect(inboxProjectOptions([alpha, beta], { alpha: "Zeta" }).map(({ label }) => label)).toEqual(["All projects", "beta", "Zeta"]);
    expect(inboxProjectOptions([alpha, item({ projectId: null })], {})).toEqual([]);
    expect(filterInbox([alpha, beta], "alpha")).toEqual([alpha]);
    expect(filterInbox([alpha, beta], ALL_INBOX_PROJECTS)).toEqual([alpha, beta]);
  });

  it("opens the verdict, file, run, terminal, chat, then project", () => {
    const run = { ...sampleAgentRun, id: "run_late", sessionId: "s1" };
    const session = { ...sampleClaudeSession, sessionId: "s2" };
    const open = (patch: Partial<InboxItem>) => inboxTarget(item({ projectId: "web", ...patch }), [run], [session]);
    expect(open({ verdictId: "vrd_1", agentRunId: "run_1" })).toMatchObject({ page: "verdicts", params: { verdictId: "vrd_1" } });
    expect(open({ kind: "file", artifactId: "art_1", agentRunId: "run_1" })).toMatchObject({ page: "files", params: { artifactId: "art_1", projectId: "web" } });
    expect(open({ agentRunId: "run_1", terminalId: "trm_1" })).toMatchObject({ page: "agents", params: { runId: "run_1" } });
    expect(open({ terminalId: "trm_1", sessionId: "s1" })).toMatchObject({ page: "terminals", params: { terminalId: "trm_1" } });
    expect(open({ sessionId: "s1" })).toMatchObject({ page: "agents", params: { runId: "run_late" } });
    expect(open({ sessionId: "s2" })).toEqual({ kind: "transcript", session });
    expect(open({ sessionId: "gone" })).toMatchObject({ page: "projects", params: { projectId: "web" } });
    expect(open({ projectId: null })).toBeNull();
  });

  it("names a chat after its first run, or the Claude Code session without runs", () => {
    const first = { ...sampleAgentRun, id: "run_1", sessionId: "s1", prompt: "Fix login", title: "Login fix", startedAt: "2026-09-01T00:00:00.000Z" };
    const reply = { ...first, id: "run_2", prompt: "now ship it", title: null, startedAt: "2026-09-02T00:00:00.000Z" };
    const sessions = [{ ...sampleClaudeSession, sessionId: "s2", title: "From the terminal" }];
    const titleOf = (claudeTitles: boolean) => chatTitleLookup([reply, first], sessions, claudeTitles);
    expect(titleOf(false)({ agentRunId: "run_2", sessionId: null })).toBe("Fix login");
    expect(titleOf(true)({ agentRunId: null, sessionId: "s1" })).toBe("Login fix");
    expect(titleOf(true)({ agentRunId: null, sessionId: "s2" })).toBe("From the terminal");
    expect(titleOf(true)({ agentRunId: null, sessionId: "s3" })).toBeNull();
  });

  it("marks the button while something is unread, louder when it waits on the user", () => {
    expect(inboxDotTone({ unreadCount: 4, attentionCount: 1 })).toBe("warning");
    expect(inboxDotTone({ unreadCount: 4, attentionCount: 0 })).toBe("info");
    expect(inboxDotTone({ unreadCount: 0, attentionCount: 0 })).toBeNull();
  });

  it("says in the button's label what is waiting", () => {
    expect(inboxButtonLabel({ unreadCount: 4, attentionCount: 1 })).toBe("Inbox: 1 item waiting on you");
    expect(inboxButtonLabel({ unreadCount: 4, attentionCount: 0 })).toBe("Inbox: 4 unread");
    expect(inboxButtonLabel({ unreadCount: 0, attentionCount: 0 })).toBe("Inbox");
  });
});
