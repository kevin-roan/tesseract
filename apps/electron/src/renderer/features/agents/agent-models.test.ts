import { describe, expect, it } from "vitest";
import { agentModelKey, agentModelOptions, MODEL_OPTIONS, runAgentModel } from "./model";

describe("agent models", () => {
  it("lists Claude's aliases, or opencode's models after its default", () => {
    expect(agentModelOptions("claude", ["opencode/big-pickle"])).toBe(MODEL_OPTIONS);
    expect(agentModelOptions("opencode", ["opencode/big-pickle"]).map((option) => option.id)).toEqual(["", "opencode/big-pickle"]);
    expect(agentModelOptions("opencode", [], "anthropic/claude-sonnet-4-5").map((option) => option.id)).toEqual(["", "anthropic/claude-sonnet-4-5"]);
  });

  it("keeps a run's model only when it fits its agent", () => {
    expect(agentModelKey("claude", "opus")).toBe("opus");
    expect(agentModelKey("claude", "opencode/big-pickle")).toBe("");
    expect(agentModelKey("opencode", "opencode/big-pickle")).toBe("opencode/big-pickle");
    expect(agentModelKey("opencode", "opus")).toBe("");
    expect(runAgentModel("claude", "sonnet")).toBe("sonnet");
    expect(runAgentModel("claude", "opencode/big-pickle")).toBeUndefined();
    expect(runAgentModel("opencode", "opencode/big-pickle")).toBe("opencode/big-pickle");
    expect(runAgentModel("opencode", "")).toBeUndefined();
  });
});
