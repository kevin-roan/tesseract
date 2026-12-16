import type { AgentRun } from "@tesseract/protocol";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";
import { describe, expect, it, vi } from "vitest";
import { conversationCommands } from "./conversation-commands";

const run = (patch: Partial<AgentRun>): AgentRun => ({ ...sampleAgentRun, state: "succeeded", archivedAt: null, endedAt: null, projectId: null, ...patch });
const NOW = Date.parse("2026-12-16T12:00:00Z");

describe("conversationCommands", () => {
  it("keeps the newest turn of each chat, newest chat first, skipping archived ones", () => {
    const open = vi.fn();
    const commands = conversationCommands(
      [
        run({ id: "a1", sessionId: "s_a", prompt: "Old turn", startedAt: "2026-12-10T10:00:00Z" }),
        run({ id: "a2", sessionId: "s_a", prompt: "Newer turn", startedAt: "2026-12-15T10:00:00Z", projectId: "tesseract" }),
        run({ id: "b1", sessionId: "s_b", prompt: "Other chat", startedAt: "2026-12-16T11:00:00Z", state: "running" }),
        run({ id: "c1", sessionId: "s_c", prompt: "Archived", startedAt: "2026-12-16T11:30:00Z", archivedAt: "2026-12-16T11:40:00Z" }),
      ],
      { tesseract: "Tesseract" },
      NOW,
      open,
    );
    expect(commands.map((command) => command.id)).toEqual(["conversation:b1", "conversation:a2"]);
    expect(commands[0]).toMatchObject({ icon: "activity", redactSubtitle: false });
    expect(commands[1]).toMatchObject({ icon: "agents", redactSubtitle: true });
    expect(commands[1]?.keywords).toContain("Tesseract");
    commands[1]?.run();
    expect(open).toHaveBeenCalledWith("a2");
  });
});
