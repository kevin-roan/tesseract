import { describe, expect, test } from "bun:test";
import { sampleBrainContext } from "../src/fixtures";
import { BrainContextSchema, CreateBrainContextSchema, LIMITS, ServerEventSchema, StartAgentRunSchema, UpdateBrainContextSchema } from "../src";

describe("brain", () => {
  test("a context comes from a chat or from a text, not both", () => {
    expect(BrainContextSchema.parse(sampleBrainContext)).toEqual(sampleBrainContext);
    expect(CreateBrainContextSchema.safeParse({ from: { sessionId: "s-1" } }).success).toBe(true);
    expect(CreateBrainContextSchema.safeParse({ title: "Notes", content: "Text" }).success).toBe(true);
    expect(CreateBrainContextSchema.safeParse({ title: "Notes", content: "Text", from: { sessionId: "s-1" } }).success).toBe(false);
    expect(UpdateBrainContextSchema.safeParse({}).success).toBe(false);
  });

  test("runs carry a few contexts and events tell of changes", () => {
    const ids = (count: number) => Array.from({ length: count }, () => sampleBrainContext.id);
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", brainContextIds: ids(LIMITS.maxRunBrainContexts) }).success).toBe(true);
    expect(StartAgentRunSchema.safeParse({ prompt: "hi", brainContextIds: ids(LIMITS.maxRunBrainContexts + 1) }).success).toBe(false);
    expect(ServerEventSchema.safeParse({ type: "brain.updated", context: sampleBrainContext }).success).toBe(true);
    expect(ServerEventSchema.safeParse({ type: "brain.deleted", id: sampleBrainContext.id }).success).toBe(true);
  });
});
