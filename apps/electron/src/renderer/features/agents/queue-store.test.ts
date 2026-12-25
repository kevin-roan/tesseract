import { beforeEach, describe, expect, it } from "vitest";
import { combineQueued, mergeDraft, queuedAttachments, useQueueStore } from "./queue-store";

describe("follow-up queue", () => {
  beforeEach(() => useQueueStore.setState({ queues: {} }));

  it("keeps messages per run in order and empties a run on take", () => {
    const { enqueue, take } = useQueueStore.getState();
    enqueue("run_a", { prompt: "first", attachmentIds: [], attachments: [], brainContexts: [] });
    enqueue("run_a", { prompt: "second", attachmentIds: ["upl_1"], attachments: [], brainContexts: [] });
    enqueue("run_b", { prompt: "other", attachmentIds: [], attachments: [], brainContexts: [] });
    const taken = take("run_a");
    expect(taken.map((message) => message.prompt)).toEqual(["first", "second"]);
    expect(useQueueStore.getState().queues.run_a).toBeUndefined();
    expect(useQueueStore.getState().queues.run_b).toHaveLength(1);
    expect(take("run_a")).toEqual([]);
  });

  it("removes a single queued message", () => {
    const { enqueue, remove } = useQueueStore.getState();
    enqueue("run_a", { prompt: "keep", attachmentIds: [], attachments: [], brainContexts: [] });
    enqueue("run_a", { prompt: "drop", attachmentIds: [], attachments: [], brainContexts: [] });
    const drop = useQueueStore.getState().queues.run_a![1]!;
    remove("run_a", drop.id);
    expect(useQueueStore.getState().queues.run_a!.map((message) => message.prompt)).toEqual(["keep"]);
  });

  it("hands out the oldest message and moves the rest to the run it started", () => {
    const { enqueue, shift, move } = useQueueStore.getState();
    enqueue("run_a", { prompt: "first", attachmentIds: ["upl_1"], attachments: [], brainContexts: [] });
    enqueue("run_a", { prompt: "second", attachmentIds: [], attachments: [], brainContexts: [] });
    enqueue("run_a", { prompt: "third", attachmentIds: [], attachments: [], brainContexts: [] });
    expect(shift("run_a")?.prompt).toBe("first");
    move("run_a", "run_b");
    expect(useQueueStore.getState().queues.run_a).toBeUndefined();
    expect(useQueueStore.getState().queues.run_b!.map((message) => message.prompt)).toEqual(["second", "third"]);
    expect(shift("run_b")?.prompt).toBe("second");
    expect(shift("run_b")?.prompt).toBe("third");
    expect(shift("run_b")).toBeNull();
  });

  it("keeps what a queued message shows of its files", () => {
    const draft = { key: "k1", name: "shot.png", mimeType: "image/png", size: 10, kind: "image" as const, status: "ready" as const, upload: null, error: null, data: "AA==", previewUrl: "data:image/png;base64,AA==" };
    expect(queuedAttachments([draft])).toEqual([{ key: "k1", name: "shot.png", kind: "image", size: 10, previewUrl: "data:image/png;base64,AA==" }]);
  });

  it("combines queued messages into one follow-up", () => {
    expect(
      combineQueued([
        { id: "1", prompt: "a", attachmentIds: ["x"], attachments: [], brainContexts: [] },
        { id: "2", prompt: "b", attachmentIds: ["y"], attachments: [], brainContexts: [] },
      ]),
    ).toEqual({ prompt: "a\n\nb", attachmentIds: ["x", "y"], brainContexts: [] });
  });

  it("restores queued text ahead of the current draft", () => {
    expect(mergeDraft("", "queued")).toBe("queued");
    expect(mergeDraft("typing", "queued")).toBe("queued\n\ntyping");
  });
});
