import { expect, test } from "bun:test";
import { limitWait } from "../src";

const at = "2026-01-01T10:00:00.000Z";
const later = "2026-01-01T10:00:30.000Z";
const run = { id: "run_a", sessionId: "s", startedAt: "2026-01-01T08:00:00.000Z", limitResetsAt: at, autoResumeAt: null };
const before = Date.parse("2026-01-01T09:00:00.000Z");

test("limitWait tells where a limited chat stands", () => {
  expect(limitWait({ ...run, limitResetsAt: null }, [], before)).toBeNull();
  expect(limitWait({ ...run, autoResumeAt: later }, [run], before)).toEqual({ kind: "waiting", at: later });
  expect(limitWait(run, [run], before)).toEqual({ kind: "limited", at });
  expect(limitWait(run, [run], Date.parse(later))).toEqual({ kind: "reset" });
  expect(limitWait(run, [{ id: "run_b", sessionId: "s2", resumedSessionId: "s", startedAt: at }], before)).toBeNull();
});
