import { CLAUDE_EFFORTS, type Provider, type ProviderSettings } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { agentModelKey, effortNeedsModel, effortOptions, runAgentModel, runEffort } from "./model";
import {
  addedProviderName,
  favoriteGroups,
  followUpBlock,
  keptEffort,
  legacyProviderSettings,
  modelOptions,
  pickModel,
  providerIssue,
  resolveChoice,
  runProvider,
  searchModels,
  startChoice,
  type AgentChoice,
  type ModelGroup,
} from "./providers";

const provider = (id: string, settings: ProviderSettings = sampleProviderSettings): Provider => settings.providers.find((entry) => entry.id === id)!;

function withProvider(id: string, change: Partial<Provider>): ProviderSettings {
  return { ...sampleProviderSettings, providers: sampleProviderSettings.providers.map((entry) => (entry.id === id ? { ...entry, ...change } : entry)) };
}

const ids = (groups: readonly ModelGroup[]) => groups.map((group) => [group.provider.id, group.options.map(({ id }) => id)]);
const work: AgentChoice = { providerId: "codex-work", agent: "codex", model: "gpt-6-sol", effort: "high" };

describe("agent models", () => {
  it("lists the default first and keeps an unknown or hidden current model", () => {
    expect(modelOptions(provider("claude")).map(({ label }) => label)).toEqual(["Default model", "Opus", "Sonnet", "Haiku"]);
    expect(modelOptions(provider("codex")).map(({ id }) => id)).toEqual(["", "gpt-6-sol"]);
    expect(modelOptions(provider("codex"), "gpt-5.5").map(({ id }) => id)).toEqual(["", "gpt-6-sol", "gpt-5.5"]);
    expect(modelOptions(provider("opencode"), "x/gone").map(({ id }) => id)).toEqual(["", "x/gone", "anthropic/claude-sonnet-5-6", "opencode/big-pickle"]);
  });

  it("offers the effort levels of the model, and asks for one when only models have them", () => {
    const opencode = provider("opencode");
    expect(effortOptions(provider("claude"), "").map(({ id }) => id)).toEqual(["", ...CLAUDE_EFFORTS]);
    expect(effortOptions(opencode, "anthropic/claude-sonnet-5-6").map(({ label }) => label)).toEqual(["Default effort", "Low", "High"]);
    expect(effortOptions(opencode, "opencode/big-pickle")).toHaveLength(1);
    expect(effortNeedsModel(opencode, "")).toBe(true);
    expect(effortNeedsModel(opencode, "opencode/big-pickle")).toBe(false);
    expect(effortNeedsModel(provider("claude"), "")).toBe(false);
    expect(effortNeedsModel(provider("cursor"), "")).toBe(false);
  });

  it("sends a model and effort only when they fit the agent", () => {
    expect(runEffort("claude", "", "max")).toBe("max");
    expect(runEffort("claude", "opus", "minimal")).toBeUndefined();
    expect(runEffort("opencode", "opencode/a", "minimal")).toBe("minimal");
    expect(runEffort("opencode", "", "high")).toBeUndefined();
    expect(agentModelKey("claude", "claude-opus-5-6")).toBe("claude-opus-5-6");
    expect(agentModelKey("claude", "opencode/big-pickle")).toBe("");
    expect(agentModelKey("opencode", "opus")).toBe("");
    expect(agentModelKey("codex", null)).toBe("");
    expect(runAgentModel("codex", "gpt-6-sol")).toBe("gpt-6-sol");
    expect(runAgentModel("opencode", "")).toBeUndefined();
  });

  it("drops an effort the new model does not have", () => {
    expect(keptEffort(provider("claude"), "opus", "max")).toBe("max");
    expect(pickModel(provider("codex-work"), "gpt-6-sol", "high")).toEqual(work);
    expect(pickModel(provider("codex-work"), "gpt-6-sol", "max").effort).toBe("");
    expect(pickModel(provider("opencode"), "opencode/big-pickle", "high").effort).toBe("");
  });

  it("names the agent and provider in every start, Claude included", () => {
    expect(startChoice({ providerId: "claude", agent: "claude", model: "", effort: "" })).toEqual({ agent: "claude", providerId: "claude" });
    expect(startChoice(work)).toEqual({ agent: "codex", providerId: "codex-work", model: "gpt-6-sol", effort: "high" });
  });
});

describe("provider choice", () => {
  it("follows the default until the user picks", () => {
    const settings = { ...sampleProviderSettings, defaultSelection: { providerId: "codex-work", model: "gpt-6-sol", effort: "high" } };
    expect(resolveChoice(settings, null)).toEqual(work);
    const claude: AgentChoice = { providerId: "claude", agent: "claude", model: "opus", effort: "" };
    expect(resolveChoice(settings, claude)).toBe(claude);
  });

  it("goes back to the default when the picked provider is off or gone", () => {
    const fallback = { providerId: "claude", agent: "claude", model: "", effort: "" };
    expect(resolveChoice(withProvider("codex-work", { enabled: false }), work)).toEqual(fallback);
    expect(resolveChoice(sampleProviderSettings, { ...work, providerId: "gone" })).toEqual(fallback);
    expect(resolveChoice({ ...sampleProviderSettings, providers: sampleProviderSettings.providers.map((entry) => ({ ...entry, enabled: false })) }, work)).toBeNull();
  });

  it("explains a provider that is not ready", () => {
    expect(providerIssue(provider("claude"))).toBeNull();
    expect(providerIssue({ ...provider("codex"), state: "checking" })).toBeNull();
    expect(providerIssue(provider("codex"))).toBe("Run codex login to sign in.");
    expect(providerIssue({ ...provider("cursor"), message: null })).toBe("Its CLI is not installed.");
  });

  it("searches ready providers by label, id and provider, and collects favorites", () => {
    const all = sampleProviderSettings.providers.filter(({ enabled }) => enabled);
    expect(ids(searchModels(all, "sonnet"))).toEqual([["claude", ["sonnet"]], ["opencode", ["anthropic/claude-sonnet-5-6"]]]);
    expect(ids(searchModels(all, "work gpt"))).toEqual([["codex-work", ["gpt-6-sol"]]]);
    expect(searchModels(all, "gpt-5.5")).toEqual([]);
    expect(ids(favoriteGroups(all))).toEqual([["opencode", ["anthropic/claude-sonnet-5-6"]]]);
  });

  it("stands in with Claude and OpenCode for an old controller", () => {
    const legacy = legacyProviderSettings({ models: ["opencode/a"], efforts: { "opencode/a": ["low"] } });
    expect(legacy.providers.map(({ id }) => id)).toEqual(["claude", "opencode"]);
    expect(modelOptions(provider("opencode", legacy)).map(({ id }) => id)).toEqual(["", "opencode/a"]);
    expect(effortOptions(provider("opencode", legacy), "opencode/a")).toHaveLength(2);
    expect(resolveChoice(legacy, null)).toMatchObject({ providerId: "claude", agent: "claude" });
  });
});

describe("follow-ups", () => {
  it("stay with the run's provider, or its agent's built-in one", () => {
    expect(runProvider(sampleProviderSettings, { agent: "codex", providerId: "codex-work" }).name).toBe("Codex Work");
    expect(runProvider(sampleProviderSettings, { agent: "opencode", providerId: null }).id).toBe("opencode");
    expect(addedProviderName(sampleProviderSettings, { agent: "codex", providerId: "codex-work" })).toBe("Codex Work");
    expect(addedProviderName(sampleProviderSettings, { agent: "codex", providerId: "codex" })).toBeNull();
    expect(addedProviderName(sampleProviderSettings, { agent: "codex", providerId: "old-codex" })).toBe("old-codex");
  });

  it("are blocked while that provider is off or gone", () => {
    expect(followUpBlock(sampleProviderSettings, { agent: "claude", providerId: null })).toBeNull();
    expect(followUpBlock(sampleProviderSettings, { agent: "codex", providerId: "codex" })).toBeNull();
    expect(followUpBlock(sampleProviderSettings, { agent: "antigravity", providerId: "antigravity" })?.short).toBe("Antigravity is turned off");
    expect(followUpBlock(sampleProviderSettings, { agent: "codex", providerId: "old-codex" })?.short).toBe("old-codex was removed");
  });
});
