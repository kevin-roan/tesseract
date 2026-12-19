import type { InboxItem } from "@tesseract/protocol";
import { sampleInboxItem } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { inboxNotification, InboxNotifier, notificationText } from "./notify";

const item = (patch: Partial<InboxItem>): InboxItem => ({ ...sampleInboxItem, readAt: null, artifactId: null, ...patch });

describe("InboxNotifier", () => {
  it("notifies unread attention and outcome items, not status or read ones", () => {
    const notifier = new InboxNotifier(() => 0);
    expect(notifier.shouldNotify(item({ id: "inb_a", kind: "permission" }))).toBe(true);
    expect(notifier.shouldNotify(item({ id: "inb_b", kind: "needs_input" }))).toBe(true);
    expect(notifier.shouldNotify(item({ id: "inb_c", kind: "completed" }))).toBe(true);
    expect(notifier.shouldNotify(item({ id: "inb_d", kind: "status" }))).toBe(false);
    expect(notifier.shouldNotify(item({ id: "inb_e", kind: "permission", readAt: "2026-01-01T00:00:00.000Z" }))).toBe(false);
  });

  it("notifies a run's outcome once although the Stop hook and the run end both bump it", () => {
    let now = 0;
    const notifier = new InboxNotifier(() => now);
    const done = item({ id: "inb_r", kind: "completed", agentRunId: "run_1" });
    expect(notifier.shouldNotify(done)).toBe(true);
    now = 60_000;
    expect(notifier.shouldNotify(done)).toBe(false);
    expect(notifier.shouldNotify({ ...done, agentRunId: "run_2" })).toBe(true);
  });

  it("notifies a repeated attention item again after the dedupe window", () => {
    let now = 0;
    const notifier = new InboxNotifier(() => now);
    const waiting = item({ id: "inb_w", kind: "needs_input", agentRunId: null });
    expect(notifier.shouldNotify(waiting)).toBe(true);
    now = 5_000;
    expect(notifier.shouldNotify(waiting)).toBe(false);
    now = 20_000;
    expect(notifier.shouldNotify(waiting)).toBe(true);
  });
});

describe("inboxNotification", () => {
  it("opens the verdict monitor for verdict items", () => {
    const notifier = new InboxNotifier(() => 0);
    const verdict = item({ id: "inb_v", kind: "verdict", title: "All 4 chats finished", agentRunId: null, verdictId: "vrd_0123456789" });
    expect(notifier.shouldNotify(verdict)).toBe(true);
    expect(inboxNotification(verdict, {}).command).toEqual({ type: "navigate", page: "verdicts", params: { verdictId: "vrd_0123456789" } });
  });

  it("titles with the project name and opens the run", () => {
    const notification = inboxNotification(item({ id: "inb_x", title: "Needs your permission", body: "Allow Bash?", projectId: "web", agentRunId: "run_9" }), { web: "Web app" });
    expect(notification).toEqual({
      id: "inbox:inb_x",
      title: "Web app · Needs your permission",
      body: "Allow Bash?",
      command: { type: "navigate", page: "agents", params: { runId: "run_9" } },
    });
  });

  it("opens the terminal for a Claude terminal item", () => {
    const notification = inboxNotification(item({ projectId: null, agentRunId: null, terminalId: "trm_1", title: "Completed" }), {});
    expect(notification.title).toBe("Tesseract · Completed");
    expect(notification.command).toEqual({ type: "navigate", page: "terminals", params: { terminalId: "trm_1" } });
  });
});

describe("notificationText", () => {
  it("flattens markdown and html to plain text lines", () => {
    const body = "## Done\n**Fixed** the `bug` in [docs](https://x.dev)\n- one\n- [x] two\n1. first\n> quote\n```ts\n```\n<b>bold</b> &amp; <br>more";
    expect(notificationText(body)).toBe("Done\nFixed the bug in docs\n• one\n• two\n1. first\nquote\nbold &\nmore");
  });
});
