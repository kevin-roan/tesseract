import type { AgentRun } from "@tesseract/protocol";
import { sampleAgentRun } from "@tesseract/protocol/fixtures";

import { earlierTurns, externalOrigin, latestTurnOf, latestTurns, parentRun } from "@/features/chat/utils/messages";

const at = (minute: number) => `2026-10-08T10:${String(minute).padStart(2, "0")}:00.000Z`;
const run = (id: string, minute: number, sessionId: string | null, resumedSessionId: string | null = null): AgentRun => ({
  ...sampleAgentRun,
  id,
  startedAt: at(minute),
  sessionId,
  resumedSessionId,
});

const root = run("run_a", 0, "s1");
const second = run("run_b", 5, "s2", "s1");
const third = run("run_c", 9, "s3", "s2");
const other = run("run_x", 3, "s9");
const runs = [third, other, root, second];

describe("run chains", () => {
  it("links a follow-up to the run whose session it resumed", () => {
    expect(parentRun(runs, third)?.id).toBe("run_b");
    expect(parentRun(runs, root)).toBeNull();
  });

  it("falls back to the shared session id for runs without a resume link", () => {
    const legacy = [run("run_1", 0, "s"), run("run_2", 4, "s")];
    expect(parentRun(legacy, legacy[1]!)?.id).toBe("run_1");
  });

  it("stacks every earlier turn oldest first", () => {
    expect(earlierTurns(runs, third).map((turn) => turn.id)).toEqual(["run_a", "run_b"]);
    expect(earlierTurns(undefined, third)).toEqual([]);
  });

  it("finds the newest turn of a chat from any of its runs", () => {
    expect(latestTurnOf(runs, root).id).toBe("run_c");
    expect(latestTurnOf(runs, other).id).toBe("run_x");
  });

  it("lists each chat once", () => {
    expect(latestTurns(runs).map((item) => item.id)).toEqual(["run_c", "run_x"]);
  });

  it("names the outside session a chat continues, and nothing when a run began it", () => {
    const terminal = run("run_t", 2, "cli-1", "cli-1");
    expect(externalOrigin([terminal, other], terminal)).toBe("cli-1");
    expect(externalOrigin(runs, root)).toBeNull();
    expect(externalOrigin(runs, second)).toBeNull();
  });

  describe("forks", () => {
    const fork = { ...run("run_f", 12, "f1"), forkedFromRunId: "run_b", forkedFromSessionId: "s2" };
    const reply = run("run_g", 14, "f1", "f1");
    const all = [...runs, fork, reply];

    it("shows the copied history above the fork, without the original's later turns", () => {
      expect(earlierTurns(all, reply).map((turn) => turn.id)).toEqual(["run_a", "run_b", "run_f"]);
    });

    it("stays a chat of its own", () => {
      expect(parentRun(all, fork)).toBeNull();
      expect(latestTurnOf(all, root).id).toBe("run_c");
      expect(latestTurnOf(all, fork).id).toBe("run_g");
      expect(latestTurns(all).map((item) => item.id)).toEqual(["run_c", "run_x", "run_g"]);
    });

    it("goes back to the newest run of a session forked as a whole", () => {
      const whole = { ...run("run_w", 12, "w1"), forkedFromRunId: null, forkedFromSessionId: "s1" };
      expect(earlierTurns([...runs, whole], whole).map((turn) => turn.id)).toEqual(["run_a"]);
    });

    it("names the session it came from when the run is not listed", () => {
      expect(externalOrigin([fork], fork)).toBe("s2");
      expect(externalOrigin(all, fork)).toBeNull();
    });
  });
});
