import type { SessionMessage } from "@tesseract/protocol";
import { describe, expect, it } from "vitest";
import { buildSessionTimeline } from "./session-timeline";

const message = (id: string, role: SessionMessage["role"], text: string, tools: string[] = [], second = 0): SessionMessage => ({
  id,
  role,
  text,
  tools,
  at: `2026-12-24T10:00:${String(second).padStart(2, "0")}.000Z`,
});

describe("buildSessionTimeline", () => {
  it("folds consecutive tool calls into one activity between replies", () => {
    const items = buildSessionTimeline([
      message("u1", "user", "build the privacy policy url"),
      message("a1", "assistant", "", ["Bash: git show: HEAD"], 2),
      message("a2", "assistant", "", ["Write: page.tsx", "TodoWrite"], 5),
      message("a3", "assistant", "Done.", [], 9),
    ]);
    expect(items.map(({ kind }) => kind)).toEqual(["prompt", "activity", "text"]);
    expect(items[1]!.steps.map(({ tool, text }) => [tool, text])).toEqual([
      ["Bash", "git show: HEAD"],
      ["Write", "page.tsx"],
      ["TodoWrite", ""],
    ]);
    expect(items[1]).toMatchObject({ startedAt: "2026-12-24T10:00:00.000Z", endedAt: "2026-12-24T10:00:09.000Z" });
  });

  it("starts a new activity after each prompt and keeps a reply above its own tools", () => {
    const items = buildSessionTimeline([
      message("a1", "assistant", "Looking.", ["Read: a.ts"]),
      message("u1", "user", "go on", [], 20),
      message("a2", "assistant", "", ["Read: b.ts"], 21),
    ]);
    expect(items.map(({ kind }) => kind)).toEqual(["text", "activity", "prompt", "activity"]);
    expect(items[1]!.endedAt).toBe("2026-12-24T10:00:00.000Z");
  });
});
