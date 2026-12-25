import { describe, expect, it } from "vitest";
import { addPreviousChat } from "./previous-chat";

describe("addPreviousChat", () => {
  it("records links, ignores invalid/self links, refreshes existing keys, and trims to limit", () => {
    const initial = addPreviousChat({}, "run_2", "run_1", 2);
    expect(initial).toEqual({ run_2: "run_1" });
    expect(addPreviousChat(initial, "run_2", "run_2", 2)).toBe(initial);
    expect(addPreviousChat(initial, "", "run_1", 2)).toBe(initial);
    const second = addPreviousChat(initial, "run_3", "run_2", 2);
    expect(second).toEqual({ run_2: "run_1", run_3: "run_2" });
    const third = addPreviousChat(second, "run_4", "run_3", 2);
    expect(third).toEqual({ run_3: "run_2", run_4: "run_3" });
    expect(addPreviousChat(third, "run_3", "run_0", 2)).toEqual({ run_4: "run_3", run_3: "run_0" });
  });
});
