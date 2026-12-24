import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { AgentRunDetailSchema, AgentRunSchema, ProviderSettingsSchema, type AgentRunDetail, type Provider, type ProviderSettings, type ServerEvent } from "@tesseract/protocol";
import { installFakeClaude, installFixture, makeTempDir, removeTempDirs, startTestController, waitFor, writeFiles, type TestController } from "./helpers";

const SECRET = "sk-very-secret-value";
const running: TestController[] = [];

async function start(workspace = makeTempDir("providers")): Promise<TestController> {
  const bin = makeTempDir("providers-bin");
  const t = await startTestController({
    workspace,
    env: {
      HOME: workspace,
      TESSERACT_CLAUDE_BIN: installFakeClaude(bin),
      TESSERACT_CODEX_BIN: installFixture(bin, "fake-codex.sh", "fake-codex"),
      TESSERACT_OPENCODE_BIN: installFixture(bin, "fake-opencode.sh", "fake-opencode"),
    },
  });
  running.push(t);
  return t;
}

async function send(t: TestController, method: string, path: string, body?: unknown): Promise<ProviderSettings> {
  const response = await t.json(method, path, body);
  if (response.status >= 300) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(response.body)}`);
  return ProviderSettingsSchema.parse(response.body);
}

const status = async (t: TestController, method: string, path: string, body?: unknown) => (await t.json(method, path, body)).status;
const find = (settings: ProviderSettings, id: string): Provider => settings.providers.find((provider) => provider.id === id)!;

async function finish(t: TestController, body: Record<string, unknown>): Promise<AgentRunDetail> {
  const started = await t.json("POST", "/v1/agent/runs", body);
  if (started.status !== 201) throw new Error(`${started.status} ${JSON.stringify(started.body)}`);
  const { id } = AgentRunSchema.parse(started.body);
  return waitFor(async () => {
    const run = AgentRunDetailSchema.parse((await t.json("GET", `/v1/agent/runs/${id}`)).body);
    return run.state === "running" ? null : run;
  }, 10_000);
}

const texts = (run: AgentRunDetail) => run.events.flatMap((event) => (event.kind === "text" ? [event.text] : []));

afterEach(async () => {
  await Promise.all(running.splice(0).map((t) => t.stop()));
  removeTempDirs();
});

describe("provider checks", () => {
  test("answer at once, then report version, sign-in and models of enabled providers", async () => {
    const t = await start();
    const events = await t.socket("/v1/events");
    const first = await send(t, "GET", "/v1/providers");
    expect(first.providers.map(({ id, enabled }) => [id, enabled])).toEqual([["claude", true], ["codex", false], ["opencode", true], ["antigravity", false], ["cursor", false]]);
    expect(find(first, "opencode").state).toBe("checking");
    expect(find(first, "codex").state).toBe("disabled");
    await events.waitFor<ServerEvent>((event) => event.type === "providers.updated" && find(event.settings, "opencode").state !== "checking");

    const codex = find(await send(t, "PATCH", "/v1/providers/codex", { enabled: true }), "codex");
    expect(codex.state).toBe("checking");
    const checked = find(await send(t, "POST", "/v1/providers/refresh", { id: "codex" }), "codex");
    expect(checked).toMatchObject({ state: "signed_out", version: "0.180.0", message: "Run `codex login` to sign in.", defaultEfforts: ["high"] });
    expect(checked.models.map(({ id, label, efforts }) => [id, label, efforts])).toEqual([["gpt-a", "GPT A", ["high", "xhigh"]], ["gpt-b", "GPT B", ["low", "high"]]]);
    events.close();
  });

  test("a broken CLI is an error without the secret, and a missing one is not installed", async () => {
    const t = await start();
    await send(t, "PATCH", "/v1/providers/codex", { enabled: true, env: [{ name: "CODEX_API_KEY", secret: true, value: SECRET }, { name: "FAKE_BROKEN", secret: false, value: "1" }] });
    const broken = find(await send(t, "POST", "/v1/providers/refresh", { id: "codex" }), "codex");
    expect(broken).toMatchObject({ state: "error", message: expect.stringContaining("bad key ***") });
    await send(t, "PATCH", "/v1/providers/codex", { config: { binaryPath: "/nonexistent/other" } });
    expect(find(await send(t, "POST", "/v1/providers/refresh", { id: "codex" }), "codex")).toMatchObject({ state: "not_installed", message: "/nonexistent/other was not found." });
  });

  test("models and settings are there again after a restart", async () => {
    const workspace = makeTempDir("providers");
    const t = await start(workspace);
    await send(t, "PATCH", "/v1/providers/codex", { enabled: true, customModels: [{ id: "mine", label: "Mine" }], hiddenModels: ["gpt-b"], favoriteModels: ["mine"], modelOrder: ["mine", "gpt-b"] });
    await send(t, "POST", "/v1/providers/refresh", { id: "codex" });
    await t.stop();
    const codex = find(await send(await start(workspace), "GET", "/v1/providers"), "codex");
    expect(codex.enabled).toBe(true);
    expect(codex.models.map(({ id, custom, hidden, favorite }) => [id, custom, hidden, favorite])).toEqual([["mine", true, false, true], ["gpt-b", false, true, false], ["gpt-a", false, false, false]]);
  });
});

describe("provider settings", () => {
  test("secrets stay in a private file and never come back", async () => {
    const t = await start();
    const events = await t.socket("/v1/events");
    const created = await send(t, "POST", "/v1/providers", { agent: "codex", name: "Codex Work", env: [{ name: "CODEX_API_KEY", secret: true, value: SECRET }] });
    expect(find(created, "codex-work").env).toEqual([{ name: "CODEX_API_KEY", secret: true, value: null }]);
    expect(find(await send(t, "POST", "/v1/providers/refresh", { id: "codex-work" }), "codex-work")).toMatchObject({ state: "ready", auth: { state: "signed_in", label: "API key" } });

    const file = join(t.config.dataDir, "provider-secrets.json");
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readFileSync(file, "utf8")).toContain(SECRET);
    expect(t.controller.services.repos.setting("providers")).not.toContain(SECRET);

    await send(t, "PATCH", "/v1/providers/codex-work", { env: [{ name: "CODEX_API_KEY", secret: true }, { name: "EXTRA", secret: false, value: "1" }] });
    expect(readFileSync(file, "utf8")).toContain(SECRET);
    expect(await status(t, "PATCH", "/v1/providers/codex-work", { env: [{ name: "OTHER", secret: true }] })).toBe(400);

    const run = await finish(t, { providerId: "codex-work", prompt: "crash" });
    expect(run).toMatchObject({ state: "failed", error: "crashed with ***" });
    await send(t, "DELETE", "/v1/providers/codex-work");
    expect(readFileSync(file, "utf8")).not.toContain(SECRET);
    expect(JSON.stringify(events.messages)).not.toContain(SECRET);
    const logs = existsSync(t.config.logsDir) ? readdirSync(t.config.logsDir).map((name) => join(t.config.logsDir, name)).filter((path) => statSync(path).isFile()) : [];
    for (const path of logs) expect(readFileSync(path, "utf8")).not.toContain(SECRET);
    events.close();
  });

  test("ids are unique, Claude has one provider, and a deleted default falls back", async () => {
    const t = await start();
    for (let count = 0; count < 2; count += 1) await send(t, "POST", "/v1/providers", { agent: "codex", name: "Same name" });
    const listed = await send(t, "GET", "/v1/providers");
    expect(listed.providers.slice(-2).map(({ id }) => id)).toEqual(["same-name", "same-name-2"]);
    expect(await status(t, "POST", "/v1/providers", { agent: "codex", name: "x", id: "claude" })).toBe(409);
    expect(await status(t, "POST", "/v1/providers", { agent: "claude", name: "Second" })).toBe(400);
    expect(await status(t, "PATCH", "/v1/providers/opencode", { config: { homePath: "/x" } })).toBe(400);
    expect(await status(t, "PATCH", "/v1/providers/claude", { env: [{ name: "CLAUDE_CONFIG_DIR", secret: false, value: "/x" }] })).toBe(400);

    expect(await status(t, "PUT", "/v1/providers/default", { providerId: "opencode", model: "opus", effort: null })).toBe(400);
    expect((await send(t, "PUT", "/v1/providers/default", { providerId: "same-name", model: "gpt-a", effort: "high" })).defaultSelection.providerId).toBe("same-name");
    expect((await send(t, "DELETE", "/v1/providers/same-name")).defaultSelection).toEqual({ providerId: "claude", model: null, effort: null });
  });

  test("deleting a built-in provider resets it; a damaged entry leaves the others", async () => {
    const workspace = makeTempDir("providers");
    const t = await start(workspace);
    await send(t, "PATCH", "/v1/providers/opencode", { enabled: false, name: "Mine" });
    expect(find(await send(t, "DELETE", "/v1/providers/opencode"), "opencode")).toMatchObject({ enabled: true, name: "OpenCode" });
    await send(t, "POST", "/v1/providers", { agent: "codex", name: "Kept" });
    const saved = JSON.parse(t.controller.services.repos.setting("providers")!) as { providers: unknown[] };
    saved.providers.unshift({ id: "broken", agent: "nope" }, null);
    t.controller.services.repos.saveSetting("providers", JSON.stringify(saved), new Date().toISOString());
    await t.stop();
    expect((await send(await start(workspace), "GET", "/v1/providers")).providers.map(({ id }) => id)).toEqual(["claude", "codex", "opencode", "antigravity", "cursor", "kept"]);
  });
});

describe("runs with providers", () => {
  test("use the provider's home, variables and arguments, and count only their own tokens", async () => {
    const workspace = makeTempDir("providers");
    writeFiles(workspace, { "codex-home/auth": "" });
    const t = await start(workspace);
    await send(t, "POST", "/v1/providers", { agent: "codex", name: "Work", config: { homePath: "~/codex-home", launchArgs: ["-c", "a=b"] }, env: [{ name: "TESSERACT_AGENT_RUN_ID", secret: false, value: "" }] });
    expect(find(await send(t, "POST", "/v1/providers/refresh", { id: "work" }), "work")).toMatchObject({ state: "ready", auth: { label: "ChatGPT" } });

    const run = await finish(t, { providerId: "work", prompt: "--help", model: "gpt-a", effort: "high" });
    expect(run).toMatchObject({ agent: "codex", providerId: "work", state: "succeeded", sessionId: "thread-1", claudeAccountId: null, usage: { inputTokens: 60, cacheReadTokens: 40, outputTokens: 10 } });
    expect(texts(run)[0]).toBe("args: exec -c a=b --json --skip-git-repo-check --dangerously-bypass-approvals-and-sandbox -m gpt-a --effort high -");
    expect(texts(run)[1]).toBe(`home=${workspace}/codex-home key= run=set prompt=--help`);

    const more = await finish(t, { prompt: "more", resumeSessionId: "thread-1" });
    expect(more).toMatchObject({ providerId: "work", usage: { inputTokens: 150, cacheReadTokens: 0, outputTokens: 0 } });
    expect(await status(t, "POST", "/v1/agent/runs", { prompt: "x", agent: "claude", resumeSessionId: "thread-1" })).toBe(400);
    await send(t, "DELETE", "/v1/providers/work");
    expect(await status(t, "POST", "/v1/agent/runs", { prompt: "x", resumeSessionId: "thread-1" })).toBe(409);
  });

  test("without a choice use the default; a model alone means Claude; a provider that is off is refused", async () => {
    const t = await start();
    await send(t, "PUT", "/v1/providers/default", { providerId: "opencode", model: "opencode/big-pickle", effort: null });
    expect(await finish(t, { prompt: "hi" })).toMatchObject({ providerId: "opencode", model: "opencode/big-pickle" });
    expect(await finish(t, { prompt: "hi", model: "opus" })).toMatchObject({ providerId: "claude", agent: "claude", model: "opus" });
    expect(await status(t, "POST", "/v1/agent/runs", { prompt: "x", agent: "codex" })).toBe(409);
    expect(await status(t, "POST", "/v1/agent/runs", { prompt: "x", agent: "claude", providerId: "opencode" })).toBe(400);
    expect(await status(t, "POST", "/v1/agent/runs", { prompt: "x", providerId: "opencode", model: "opus" })).toBe(400);
    expect(await status(t, "POST", "/v1/agent/runs", { prompt: "x", providerId: "gone" })).toBe(404);
    await send(t, "PATCH", "/v1/providers/opencode", { enabled: false });
    expect(await finish(t, { prompt: "hi" })).toMatchObject({ providerId: "claude" });
    expect((await t.json("GET", "/v1/opencode/models")).body).toMatchObject({ available: false });
  });
});
