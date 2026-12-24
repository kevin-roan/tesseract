import { type Provider, UpdateProviderSchema } from "@tesseract/protocol";
import { sampleProviderSettings } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import { addErrors, createBody, EMPTY_ADD_FORM, formId } from "./add/model";
import { envChanged, envErrors, envInput, envRows, newEnvRow, withApiKey } from "./env-model";
import { ENV_LABELS, MODEL_LABELS } from "./labels";
import { checkedLabel, configFromText, defaultChoices, loginCommand, runtimeChanges, selectedProvider, withModel } from "./model";
import { addCustomModel, customModelError, filterModels, modelDetail, moveModel, removeCustomModel, setFavorite, setHidden } from "./models/model";

const { providers } = sampleProviderSettings;
const find = (id: string): Provider => providers.find((provider) => provider.id === id)!;
const work = find("codex-work");

describe("provider choices", () => {
  it("falls back to the first provider", () => {
    expect(selectedProvider(sampleProviderSettings, "gone")?.id).toBe("claude");
    expect(selectedProvider(sampleProviderSettings, "codex")?.id).toBe("codex");
  });

  it("offers enabled providers, shown models and the model's efforts", () => {
    const choices = defaultChoices({ ...sampleProviderSettings, defaultSelection: { providerId: "codex", model: "gpt-6-sol", effort: "low" } })!;
    expect(choices.providers.map(({ id }) => id)).toEqual(["claude", "codex", "opencode", "cursor", "codex-work"]);
    expect(choices.models.map(({ label }) => label)).toEqual(["Default", "GPT-6-Sol"]);
    expect(choices.efforts.map(({ label }) => label)).toEqual(["Default", "low", "medium", "high"]);
    expect(defaultChoices({ ...sampleProviderSettings, providers: [find("antigravity")] })).toBeNull();
  });

  it("drops an effort the new model doesn't have", () => {
    const selection = { providerId: "opencode", model: "anthropic/claude-sonnet-5-6", effort: "high" };
    expect(withModel(sampleProviderSettings, selection, "opencode/big-pickle").effort).toBeNull();
    expect(withModel(sampleProviderSettings, { providerId: "claude", model: null, effort: "high" }, "opus")).toEqual({ providerId: "claude", model: "opus", effort: "high" });
  });

  it("tells when the oldest check was", () => {
    const at = Date.parse(work.checkedAt!);
    expect(checkedLabel([work], at + 5_000)).toBe("Checked just now");
    expect(checkedLabel([work], at + 180_000)).toBe("Checked 3m ago");
    expect(checkedLabel([work, { ...work, state: "checking" }], at)).toBe("Checking…");
    expect(checkedLabel([find("antigravity")], at)).toBeNull();
  });
});

describe("runtime", () => {
  it("sends only what changed", () => {
    expect(runtimeChanges(work, {})).toBeNull();
    expect(runtimeChanges(work, { homePath: " /home/dev/.codex-work " })).toBeNull();
    expect(runtimeChanges(work, { homePath: "", launchArgs: "--one\n\n --two=a b " })).toEqual({ homePath: null, launchArgs: ["--one", "--two=a b"] });
    expect(runtimeChanges(find("claude"), { homePath: "/ignored" })).toBeNull();
    expect(configFromText("codex", { binaryPath: "", homePath: "~/.codex-2", launchArgs: "" })).toEqual({ homePath: "~/.codex-2" });
  });

  it("signs in to the provider's own folder and binary", () => {
    expect(loginCommand(find("codex"))).toBe("codex login");
    expect(loginCommand(work)).toBe("CODEX_HOME=/home/dev/.codex-work codex login");
    expect(loginCommand({ agent: "codex", config: { binaryPath: "/opt/my codex", homePath: "~/it's", launchArgs: [] } })).toBe("CODEX_HOME=~/'it'\\''s' '/opt/my codex' login");
  });
});

describe("environment", () => {
  it("keeps saved secrets and the API key without their values", () => {
    const provider = { ...work, env: [...work.env, { name: "TOKEN", secret: true, value: null }] };
    const rows = envRows(provider);
    expect(rows.map(({ name }) => name)).toEqual(["RUST_LOG", "TOKEN"]);
    expect(envInput(provider, rows)).toEqual([
      { name: "RUST_LOG", secret: false, value: "warn" },
      { name: "TOKEN", secret: true },
      { name: "CODEX_API_KEY", secret: true },
    ]);
    expect(UpdateProviderSchema.safeParse({ env: envInput(provider, rows) }).success).toBe(true);
    expect(envChanged(provider, rows)).toBe(false);
    expect(envChanged(provider, rows.slice(1))).toBe(true);
  });

  it("replaces or removes the API key only", () => {
    expect(withApiKey(work, "sk")).toEqual([{ name: "RUST_LOG", secret: false, value: "warn" }, { name: "CODEX_API_KEY", secret: true, value: "sk" }]);
    expect(withApiKey(work, null)).toEqual([{ name: "RUST_LOG", secret: false, value: "warn" }]);
  });

  it("explains rows it can't save", () => {
    const row = (patch: object) => ({ ...newEnvRow([]), name: "A", value: "x", ...patch });
    const errorOf = (...rows: ReturnType<typeof row>[]) => Object.values(envErrors(work, rows.map((entry, index) => ({ ...entry, key: String(index) }))))[0];
    const { errors } = ENV_LABELS;
    expect(errorOf(row({}))).toBeUndefined();
    expect(errorOf(row({ name: "1A" }))).toBe(errors.name);
    expect(errorOf(row({}), row({}))).toBe(errors.duplicate);
    expect(errorOf(row({ name: "CODEX_API_KEY" }))).toBe(errors.apiKey);
    expect(errorOf(row({ secret: true, value: "" }))).toBe(errors.value);
    expect(errorOf(row({ secret: true, value: "", savedAs: "A" }))).toBeUndefined();
    expect(errorOf(row({ secret: true, value: "", savedAs: "OLD" }))).toBe(errors.savedValue);
    expect(errorOf(row({ secret: false, value: "", savedAs: "A" }))).toBe(errors.savedValue);
  });
});

describe("models", () => {
  const codex = find("codex");

  it("filters by label and ID", () => {
    expect(filterModels(work.models, "my model").map(({ id }) => id)).toEqual(["my-model"]);
    expect(filterModels(work.models, "")).toBe(work.models);
  });

  it("builds the lists the controller replaces", () => {
    expect(setHidden(codex, [codex.models[0]!], true)).toEqual({ hiddenModels: ["gpt-6-sol", "gpt-5.5"] });
    expect(setHidden(codex, codex.models, false)).toEqual({ hiddenModels: [] });
    expect(setFavorite(codex, "gpt-5.5", true)).toEqual({ favoriteModels: ["gpt-5.5"] });
    expect(moveModel(codex, "gpt-5.5", -1)).toEqual({ modelOrder: ["gpt-5.5", "gpt-6-sol"] });
    expect(moveModel(codex, "gpt-5.5", 1)).toBeNull();
    expect(addCustomModel(work, "next")).toEqual({ customModels: [{ id: "my-model", label: "My model" }, { id: "next" }] });
    expect(removeCustomModel(work, "my-model")).toEqual({ customModels: [] });
  });

  it("checks a custom model against its agent", () => {
    const { errors } = MODEL_LABELS;
    expect(customModelError(codex, "gpt-7")).toBeNull();
    expect(customModelError(codex, "two words")).toBe(errors.invalid);
    expect(customModelError(codex, "gpt-5.5")).toBe(errors.duplicate);
    expect(customModelError(find("opencode"), "gpt-7")).toBe(errors.opencode);
  });

  it("shows the ID and efforts", () => {
    expect(modelDetail(codex.models[0]!)).toBe("gpt-6-sol · Effort: low, medium, high");
  });
});

describe("adding", () => {
  it("makes a free ID from the name until one is typed", () => {
    const form = { ...EMPTY_ADD_FORM, name: "Codex Work" };
    expect(formId(form, providers)).toBe("codex-work-2");
    expect(formId({ ...form, id: "mine" }, providers)).toBe("mine");
    expect(addErrors(form, providers)).toEqual({});
    expect(Object.keys(addErrors({ ...form, name: " " }, providers))).toEqual(["name"]);
    expect(Object.keys(addErrors({ ...form, id: "Not OK" }, providers))).toEqual(["id"]);
    expect(Object.keys(addErrors({ ...form, id: "codex" }, providers))).toEqual(["id"]);
  });

  it("sends the key only to an agent that takes one", () => {
    const form = { ...EMPTY_ADD_FORM, name: "Two", apiKey: "sk" };
    expect(createBody(form, providers, null)).toEqual({ agent: "codex", name: "Two", id: "two", enabled: true, env: [{ name: "CODEX_API_KEY", secret: true, value: "sk" }] });
    expect(createBody({ ...form, agent: "opencode" }, providers, null)).not.toHaveProperty("env");
  });
});
