import { describe, expect, test } from "bun:test";
import { handoffProviders, StartAgentRunSchema, type Provider, type ProviderSettings } from "../src";

const provider = (id: string, given: Partial<Provider> = {}) => ({ id, agent: id, enabled: true, state: "ready", ...given }) as Provider;
const settings = (handoff?: boolean): ProviderSettings => ({
  providers: [provider("claude"), provider("antigravity"), provider("codex", { enabled: false }), provider("cursor", { state: "signed_out" as Provider["state"] })],
  defaultSelection: { providerId: "claude", model: null, effort: null },
  ...(handoff === undefined ? {} : { handoff }),
});
const run = { agent: "claude", providerId: null, state: "failed", sessionId: "s1" } as const;

describe("handoffProviders", () => {
  test("offers the other providers that are ready", () => {
    expect(handoffProviders(settings(true), run).map(({ id }) => id)).toEqual(["antigravity"]);
    expect(handoffProviders(settings(true), { ...run, agent: "antigravity", providerId: "antigravity" }).map(({ id }) => id)).toEqual(["claude"]);
  });

  test("none while the turn runs, without a session or with an older controller", () => {
    expect(handoffProviders(settings(true), { ...run, state: "running" })).toEqual([]);
    expect(handoffProviders(settings(true), { ...run, sessionId: null })).toEqual([]);
    expect(handoffProviders(settings(), run)).toEqual([]);
    expect(handoffProviders(undefined, run)).toEqual([]);
  });
});

describe("StartAgentRun handoff", () => {
  const body = { prompt: "go on", handoff: { runId: "run_abc1234567" }, providerId: "antigravity" };
  test("needs a provider and no other chat to start from", () => {
    expect(StartAgentRunSchema.safeParse(body).success).toBe(true);
    expect(StartAgentRunSchema.safeParse({ ...body, providerId: undefined }).success).toBe(false);
    expect(StartAgentRunSchema.safeParse({ ...body, resumeSessionId: "s1" }).success).toBe(false);
    expect(StartAgentRunSchema.safeParse({ ...body, fork: { sessionId: "s1" } }).success).toBe(false);
  });
});
