import { beforeEach, describe, expect, it } from "vitest";
import { combineQueued, mergeDraft, useQueueStore } from "./queue-store";

describe("follow-up queue", () => {
  beforeEach(() => useQueueStore.setState({ queues: {} }));

  it("keeps messages per run in order and empties a run on take", () => {
    const { enqueue, take } = useQueueStore.getState();
    enqueue("run_a", { prompt: "first", attachmentIds: [] });
    enqueue("run_a", { prompt: "second", attachmentIds: ["upl_1"] });
    enqueue("run_b", { prompt: "other", attachmentIds: [] });
    const taken = take("run_a");
    expect(taken.map((message) => message.prompt)).toEqual(["first", "second"]);
    expect(useQueueStore.getState().queues.run_a).toBeUndefined();
    expect(useQueueStore.getState().queues.run_b).toHaveLength(1);
    expect(take("run_a")).toEqual([]);
  });

  it("removes a single queued message", () => {
    const { enqueue, remove } = useQueueStore.getState();
    enqueue("run_a", { prompt: "keep", attachmentIds: [] });
    enqueue("run_a", { prompt: "drop", attachmentIds: [] });
    const drop = useQueueStore.getState().queues.run_a![1]!;
    remove("run_a", drop.id);
    expect(useQueueStore.getState().queues.run_a!.map((message) => message.prompt)).toEqual(["keep"]);
  });

  it("combines queued messages into one follow-up", () => {
    expect(
      combineQueued([
        { id: "1", prompt: "a", attachmentIds: ["x"] },
        { id: "2", prompt: "b", attachmentIds: ["y"] },
      ]),
    ).toEqual({ prompt: "a\n\nb", attachmentIds: ["x", "y"] });
  });

  it("restores queued text ahead of the current draft", () => {
    expect(mergeDraft("", "queued")).toBe("queued");
    expect(mergeDraft("typing", "queued")).toBe("queued\n\ntyping");
  });
});
