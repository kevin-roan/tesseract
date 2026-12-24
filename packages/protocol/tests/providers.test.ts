import { describe, expect, test } from "bun:test";
import {
  AGENT_KINDS,
  CreateProviderSchema,
  DispatchIssueSchema,
  effectiveSelection,
  pickableModels,
  PROVIDER_DRIVERS,
  providerEfforts,
  providerIdFromName,
  ProviderSettingsSchema,
  ServerEventSchema,
  StartAgentRunSchema,
  UpdateProviderSchema,
  type ProviderSettings,
} from "../src/index";
import { sampleProviderSettings } from "../src/fixtures";

const ok = (schema: { safeParse(value: unknown): { success: boolean } }, value: unknown) => schema.safeParse(value).success;
const provider = (id: string) => sampleProviderSettings.providers.find((entry) => entry.id === id)!;

describe("provider schemas", () => {
  test("settings and their event round-trip", () => {
    expect(ProviderSettingsSchema.parse(sampleProviderSettings)).toEqual(sampleProviderSettings);
    const event = { type: "providers.updated", settings: sampleProviderSettings };
    expect(ServerEventSchema.parse(event) as unknown).toEqual(event);
  });

  test("create checks the id, color and variables", () => {
    const body = { agent: "codex", name: "Work" };
    expect(ok(CreateProviderSchema, { ...body, id: "codex-work", accentColor: "#7C5CFF", env: [{ name: "A", secret: true, value: "x" }] })).toBe(true);
    expect(ok(CreateProviderSchema, { ...body, id: "Codex Work" })).toBe(false);
    expect(ok(CreateProviderSchema, { ...body, accentColor: "red" })).toBe(false);
    expect(ok(CreateProviderSchema, { ...body, env: [{ name: "A-B", secret: false, value: "x" }] })).toBe(false);
    expect(ok(CreateProviderSchema, { ...body, env: [{ name: "A", secret: false, value: "x" }, { name: "A", secret: false, value: "y" }] })).toBe(false);
  });

  test("only a secret may leave its value out, and an update changes something", () => {
    expect(ok(UpdateProviderSchema, { env: [{ name: "A", secret: true }] })).toBe(true);
    expect(ok(UpdateProviderSchema, { env: [{ name: "A", secret: false }] })).toBe(false);
    expect(ok(UpdateProviderSchema, { config: { binaryPath: null } })).toBe(true);
    expect(ok(UpdateProviderSchema, {})).toBe(false);
  });
});

describe("choosing an agent for a run", () => {
  test("model ids follow the agent, and never look like an option", () => {
    for (const schema of [StartAgentRunSchema, DispatchIssueSchema]) {
      const start = (choice: object) => ok(schema, { prompt: "go", ...choice });
      expect(start({ agent: "codex", model: "gpt-6-sol", effort: "minimal" })).toBe(true);
      expect(start({ agent: "cursor", model: "claude-opus-5-6[context=1m,effort=high]" })).toBe(true);
      expect(start({ agent: "claude", model: "claude-opus-5-6" })).toBe(true);
      expect(start({ providerId: "codex-work", model: "vendor/model" })).toBe(true);
      expect(start({ model: "vendor/model" })).toBe(false);
      expect(start({ agent: "opencode", model: "opus" })).toBe(false);
      expect(start({ agent: "codex", model: "--yolo" })).toBe(false);
      expect(start({ providerId: "../x" })).toBe(false);
    }
  });
});

describe("provider helpers", () => {
  test("every agent has a driver", () => {
    expect(Object.keys(PROVIDER_DRIVERS)).toEqual([...AGENT_KINDS]);
  });

  test("pickable models: favorites first, hidden ones only while chosen, unknown choices kept", () => {
    expect(pickableModels(provider("codex")).map(({ id }) => id)).toEqual(["gpt-6-sol"]);
    expect(pickableModels(provider("codex"), "gpt-5.5").map(({ id }) => id)).toEqual(["gpt-6-sol", "gpt-5.5"]);
    expect(pickableModels(provider("codex"), "gone")[0]?.id).toBe("gone");
    const claude = provider("claude");
    const starred = { ...claude, models: claude.models.map((model) => ({ ...model, favorite: model.id === "haiku" })) };
    expect(pickableModels(starred).map(({ id }) => id)).toEqual(["haiku", "opus", "sonnet"]);
  });

  test("efforts come from the model, or the provider while none is chosen", () => {
    expect(providerEfforts(provider("codex"), null)).toEqual(["low", "medium", "high"]);
    expect(providerEfforts(provider("codex"), "gpt-5.5")).toEqual([]);
    expect(providerEfforts(undefined, null)).toEqual([]);
  });

  test("a default that is turned off falls back to a ready provider", () => {
    const off = (ids: string[]): ProviderSettings => ({
      ...sampleProviderSettings,
      providers: sampleProviderSettings.providers.map((entry) => (ids.includes(entry.id) ? { ...entry, enabled: false } : entry)),
    });
    expect(effectiveSelection(sampleProviderSettings)?.providerId).toBe("claude");
    expect(effectiveSelection(off(["claude"]))).toEqual({ providerId: "opencode", model: null, effort: null });
    expect(effectiveSelection(off(["claude", "opencode", "codex-work"]))?.providerId).toBe("codex");
    expect(effectiveSelection(off([...AGENT_KINDS, "codex-work"]))).toBeNull();
  });

  test("ids from names", () => {
    expect(providerIdFromName("Codex Work!", "codex", [])).toBe("codex-work");
    expect(providerIdFromName("Codex Work", "codex", ["codex-work", "codex-work-2"])).toBe("codex-work-3");
    expect(providerIdFromName("工作", "codex", ["codex"])).toBe("codex-2");
  });
});
