import { describe, expect, it } from "vitest";
import { cycle } from "./cycle";

describe("cycle", () => {
  it("steps through and wraps around", () => {
    expect(cycle(["a", "b", "c"], "b", 1)).toBe("c");
    expect(cycle(["a", "b", "c"], "c", 1)).toBe("a");
    expect(cycle(["a", "b", "c"], "a", -1)).toBe("c");
  });

  it("starts at an end without a current item", () => {
    expect(cycle(["a", "b"], null, 1)).toBe("a");
    expect(cycle(["a", "b"], "gone", -1)).toBe("b");
    expect(cycle([], "a", 1)).toBeNull();
  });
});
