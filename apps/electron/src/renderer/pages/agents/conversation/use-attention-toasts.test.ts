import type { InboxItem } from "@tesseract/protocol";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useToastStore } from "../../../components/Toast";
import { useAttentionToasts } from "./use-attention-toasts";

const TS = "2026-10-07T10:00:00.000Z";
const inbox = (overrides: Partial<InboxItem>): InboxItem => ({
  id: "inb_1",
  kind: "needs_input",
  title: "Claude has a question",
  body: "Pick a branch",
  projectId: null,
  sessionId: null,
  agentRunId: null,
  terminalId: null,
  artifactId: null,
  verdictId: null,
  createdAt: TS,
  updatedAt: TS,
  readAt: null,
  ...overrides,
});
const queue = () => useToastStore.getState().queue;

describe("useAttentionToasts", () => {
  beforeEach(() => useToastStore.setState({ queue: [] }));

  it("toasts an item once, bottom right, with its action", () => {
    const handlers = { openItem: vi.fn(), markRead: vi.fn() };
    const question = inbox({ id: "inb_once" });
    const file = inbox({ id: "inb_file", kind: "file", artifactId: "art_1", title: "build.apk" });
    const items = [question, file];
    const { unmount } = renderHook(() => useAttentionToasts(items, true, handlers));
    expect(queue().map((toast) => [toast.title, toast.placement, toast.action?.label])).toEqual([
      ["Claude has a question", "bottom-right", "Mark as read"],
      ["build.apk", "bottom-right", "Download"],
    ]);
    queue()[0]?.action?.run();
    queue()[1]?.action?.run();
    expect(handlers.markRead).toHaveBeenCalledWith(question);
    expect(handlers.openItem).toHaveBeenCalledWith(file);
    unmount();
    renderHook(() => useAttentionToasts(items, true, handlers));
    expect(queue()).toHaveLength(2);
  });

  it("waits for the chat to be active and drops the toast once the item is handled", () => {
    const handlers = { openItem: vi.fn(), markRead: vi.fn() };
    const items = [inbox({ id: "inb_handled" })];
    const { rerender } = renderHook((props: { items: InboxItem[]; active: boolean }) => useAttentionToasts(props.items, props.active, handlers), {
      initialProps: { items, active: false },
    });
    expect(queue()).toHaveLength(0);
    rerender({ items, active: true });
    expect(queue()).toHaveLength(1);
    rerender({ items: [], active: true });
    expect(queue()).toHaveLength(0);
  });
});
