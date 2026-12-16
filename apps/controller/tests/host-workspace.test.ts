import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HealthSchema, parsePairingLink, ProjectGitResultSchema, ProjectListSchema, ProjectSchema, SandboxStatusSchema } from "@tesseract/protocol";
import { runCli, type Output } from "../src/cli/commands";
import { ensureDirectories } from "../src/config";
import { hostWorkspaceAccess, hostWorkspaceDir, linkedRepositories, linkRepository, linkRepositoryAs, loadHostWorkspaceConfig, unrecordedServePid } from "../src/host/workspace";
import { makeTempDir, removeTempDirs, startTestController, writeFiles, type TestController } from "./helpers";

function capture(): Output & { stdout: string[]; stderr: string[] } {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return { stdout, stderr, out: (text) => stdout.push(text), err: (text) => stderr.push(text) };
}

let t: TestController;
let repo: string;

beforeAll(async () => {
  const root = makeTempDir("host-workspace");
  repo = join(root, "My Repo");
  writeFiles(repo, { "package.json": JSON.stringify({ name: "my-repo", scripts: { dev: "vite" } }) });
  const workspace = join(root, "workspace");
  writeFiles(join(root, "stack"), { ".env": "TESSERACT_MODE=tailscale\nTESSERACT_HOSTNAME=pc-sandbox\n" });
  t = await startTestController({ workspace, env: { TESSERACT_RUNTIME: "host", TESSERACT_LOCAL_SANDBOX_ENV_FILE: join(root, "stack", ".env") } });
  linkRepository(t.config, repo);
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

describe("unrecordedServePid", () => {
  function fakeProc(processes: Record<string, { command: string[]; fds: string[] }>): string {
    const root = makeTempDir("fake-proc");
    for (const [pid, { command, fds }] of Object.entries(processes)) {
      mkdirSync(join(root, pid, "fd"), { recursive: true });
      writeFileSync(join(root, pid, "cmdline"), `${command.join("\0")}\0`);
      fds.forEach((target, fd) => symlinkSync(target, join(root, pid, "fd", String(fd))));
    }
    return root;
  }

  test("finds the serve holding this workspace's database, ignoring other workspaces and commands", () => {
    const dbPath = "/ws/.agent/controller/state.db";
    const root = fakeProc({
      "100": { command: ["tesseract-controller", "host", "workspace", "serve"], fds: ["/other/.agent/controller/state.db"] },
      "200": { command: ["tesseract-controller", "host", "workspace", "pair"], fds: [dbPath] },
      "300": { command: ["/old/bin/tesseract-controller", "host", "workspace", "serve"], fds: ["/dev/null", dbPath] },
    });
    expect(unrecordedServePid({ dbPath }, root)).toBe(300);
    expect(unrecordedServePid({ dbPath: "/nowhere/state.db" }, root)).toBeNull();
  });
});

describe("host workspace config", () => {
  test("uses the host runtime, its own workspace and drops the sandbox token", () => {
    const home = makeTempDir("home");
    const config = loadHostWorkspaceConfig({ HOME: home, TESSERACT_TOKEN: "sandbox-token" }, { bind: "127.0.0.1" });
    expect(config.runtime).toBe("host");
    expect(config.workspace).toBe(join(home, ".local", "share", "tesseract", "host-workspace"));
    expect(config.host).toBe("127.0.0.1");
    expect(config.tokenFromEnv).toBeNull();
    expect(hostWorkspaceDir({ HOME: home, XDG_DATA_HOME: "/data" })).toBe("/data/tesseract/host-workspace");
  });

  test("refuses to listen on every interface", () => {
    expect(() => loadHostWorkspaceConfig({ HOME: makeTempDir("home") }, { bind: "0.0.0.0" })).toThrow(/every interface/);
  });
});

describe("linkRepository", () => {
  test("links a repository once, and suffixes another one with the same name", () => {
    const home = makeTempDir("home");
    const config = loadHostWorkspaceConfig({ HOME: home }, { bind: "127.0.0.1" });
    ensureDirectories(config);
    const first = join(home, "a", "app");
    const second = join(home, "b", "app");
    writeFiles(first, { "README.md": "a" });
    writeFiles(second, { "README.md": "b" });
    expect(linkRepository(config, first)).toEqual({ id: "app", path: realpathSync(first), created: true });
    expect(linkRepository(config, first)).toEqual({ id: "app", path: realpathSync(first), created: false });
    expect(linkRepository(config, second)).toMatchObject({ id: "app-2", created: true });
    expect(lstatSync(join(config.projectsDir, "app")).isSymbolicLink()).toBe(true);
    expect(() => linkRepository(config, join(home, "missing"))).toThrow(/does not exist/);
    expect(() => linkRepository(config, config.projectsDir)).toThrow(/inside the host workspace/);
  });
});

describe("linkRepositoryAs", () => {
  test("links under the exact id and re-points only a link whose repository is gone", () => {
    const home = makeTempDir("home");
    const config = loadHostWorkspaceConfig({ HOME: home }, { bind: "127.0.0.1" });
    ensureDirectories(config);
    const first = join(home, "a", "streaxfit");
    const second = join(home, "b", "other");
    writeFiles(first, { "README.md": "a" });
    writeFiles(second, { "README.md": "b" });
    expect(linkRepositoryAs(config, first, "nimble-lotus")).toEqual({ id: "nimble-lotus", path: realpathSync(first), created: true });
    expect(linkRepositoryAs(config, first, "nimble-lotus")).toMatchObject({ created: false });
    rmSync(first, { recursive: true });
    expect(linkRepositoryAs(config, second, "nimble-lotus")).toEqual({ id: "nimble-lotus", path: realpathSync(second), created: true });
    expect(realpathSync(join(config.projectsDir, "nimble-lotus"))).toBe(realpathSync(second));
    expect(linkedRepositories(config)).toEqual([{ id: "nimble-lotus", path: realpathSync(second) }]);
    expect(() => linkRepositoryAs(config, second, "Not Valid")).toThrow(/not a valid project id/);
    writeFiles(join(config.projectsDir, "real"), { "README.md": "x" });
    expect(linkRepositoryAs(config, second, "real")).toMatchObject({ id: "real-2", created: true });
    expect(lstatSync(join(config.projectsDir, "real")).isDirectory()).toBe(true);
  });

  test("speech-to-text defaults to whisper.cpp under the user's data dir", () => {
    const home = makeTempDir("home");
    const dir = join(home, ".local", "share", "tesseract", "whisper");
    let config = loadHostWorkspaceConfig({ HOME: home }, { bind: "127.0.0.1" });
    expect(config.stt.whisperModelsDir).toBe(join(dir, "models"));
    expect(config.stt.whisperModel).toBe(join(dir, "models", "ggml-model.bin"));
    expect(config.stt.whisperBin).toBe("whisper-cli");
    writeFiles(join(dir, "bin"), { "whisper-cli": "" });
    config = loadHostWorkspaceConfig({ HOME: home }, { bind: "127.0.0.1" });
    expect(config.stt.whisperBin).toBe(join(dir, "bin", "whisper-cli"));
    config = loadHostWorkspaceConfig({ HOME: home, TESSERACT_WHISPER_BIN: "/usr/bin/whisper", TESSERACT_WHISPER_MODELS_DIR: "/m" }, { bind: "127.0.0.1" });
    expect(config.stt).toMatchObject({ whisperBin: "/usr/bin/whisper", whisperModelsDir: "/m", whisperModel: "/m/ggml-model.bin" });
  });

  test("hostWorkspaceAccess is null until the workspace has a token", () => {
    const home = makeTempDir("home");
    const env = { HOME: home, TESSERACT_HOST_WORKSPACE_BIND: "127.0.0.1" };
    expect(hostWorkspaceAccess(env)).toBeNull();
    const config = loadHostWorkspaceConfig(env, {}, false);
    ensureDirectories(config);
    const repo = join(home, "repo");
    writeFiles(repo, { "README.md": "x" });
    linkRepositoryAs(config, repo, "proj");
    expect(hostWorkspaceAccess(env)).toBeNull();
  });
});

describe("host runtime controller", () => {
  test("reports the host runtime and the sandbox on the same computer", async () => {
    const health = HealthSchema.parse((await t.json("GET", "/v1/health")).body);
    expect(health.runtime).toBe("host");
    expect(health.localSandbox).toBe("pc-sandbox");
    expect(SandboxStatusSchema.parse((await t.json("GET", "/v1/status")).body).runtime).toBe("host");
  });

  test("lists linked repositories at their host path", async () => {
    const list = ProjectListSchema.parse((await t.json("GET", "/v1/projects")).body);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: "my-repo", name: "my-repo", path: realpathSync(repo), runtime: "host", scripts: ["dev"] });
  });

  test("refuses to sync projects", async () => {
    const sync = await t.request("POST", "/v1/projects/my-repo/sync", new Uint8Array(), { "Content-Type": "application/x-tar" });
    expect(sync.status).toBe(400);
  });

  test("runs git commit, pull and push in the host repository", async () => {
    const git = (...args: string[]) => Bun.spawnSync(["git", "-C", repo, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } });
    git("init", "-q");
    git("config", "user.email", "me@example.invalid");
    git("config", "user.name", "Me");
    writeFiles(repo, { "notes.md": "hello" });
    expect((await t.json("POST", "/v1/projects/my-repo/git", { action: "commit" })).status).toBe(400);
    const commit = await t.json("POST", "/v1/projects/my-repo/git", { action: "commit", message: "Add notes" });
    expect(commit.status).toBe(200);
    expect(ProjectGitResultSchema.parse(commit.body).action).toBe("commit");
    expect(new TextDecoder().decode(git("log", "--format=%s").stdout).trim()).toBe("Add notes");
    const push = await t.json("POST", "/v1/projects/my-repo/git", { action: "push" });
    expect(push.status).toBe(409);
    expect((push.body as { error: { message: string } }).error.message.length).toBeGreaterThan(0);
  });

  test("deleting a host project removes the link and keeps the repository", async () => {
    const response = await t.json("DELETE", "/v1/projects/my-repo");
    expect(response.status).toBe(200);
    expect(existsSync(join(t.config.projectsDir, "my-repo"))).toBe(false);
    expect(readFileSync(join(repo, "package.json"), "utf8")).toContain("my-repo");
    linkRepository(t.config, repo);
    expect(ProjectSchema.parse((await t.json("GET", "/v1/projects/my-repo")).body).runtime).toBe("host");
  });
});

describe("tesseract-controller host workspace", () => {
  test("add and pair", async () => {
    const home = makeTempDir("home");
    const target = join(home, "repo");
    writeFiles(target, { "README.md": "x" });
    const env = { HOME: home, TESSERACT_HOST_WORKSPACE_BIND: "127.0.0.1" };
    const added = capture();
    expect(await runCli(["host", "workspace", "add", "--json"], { env, output: added, cwd: target })).toBe(0);
    expect(JSON.parse(added.stdout[0] ?? "")).toEqual({ id: "repo", path: realpathSync(target), created: true });

    const paired = capture();
    expect(await runCli(["host", "workspace", "pair", "--json"], { env, output: paired })).toBe(0);
    const pairing = JSON.parse(paired.stdout[0] ?? "") as { link: string; localUrl: string; name: string };
    expect(pairing.localUrl).toBe("http://127.0.0.1:7702");
    expect(parsePairingLink(pairing.link)).toMatchObject({ ok: true, value: { url: "http://127.0.0.1:7702", name: pairing.name } });

    const exact = capture();
    expect(await runCli(["host", "workspace", "add", "--id", "sandbox-id", "--json"], { env, output: exact, cwd: target })).toBe(0);
    expect(JSON.parse(exact.stdout[0] ?? "")).toEqual({ id: "sandbox-id", path: realpathSync(target), created: true });
    expect(hostWorkspaceAccess(env)).toMatchObject({
      url: "http://127.0.0.1:7702",
      name: pairing.name,
      projects: [
        { id: "repo", path: realpathSync(target) },
        { id: "sandbox-id", path: realpathSync(target) },
      ],
    });
    expect(await runCli(["host", "workspace", "add", "--id", "x", "--name", "y"], { env, output: capture(), cwd: target })).toBe(2);

    const stopped = capture();
    expect(await runCli(["host", "workspace", "stop", "--json"], { env, output: stopped })).toBe(0);
    expect(JSON.parse(stopped.stdout[0] ?? "")).toEqual({ stopped: false });

    const unknown = capture();
    expect(await runCli(["host", "workspace", "nope"], { env, output: unknown })).toBe(2);
  });
});
