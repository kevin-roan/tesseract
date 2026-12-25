import { afterAll, afterEach, beforeEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, mkdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import type { GitDetails, HostFolders, ProjectStorage } from "@tesseract/protocol";
import { runCli } from "../src/cli/commands";
import { loadHostWorkspaceConfig, stopWorkspace } from "../src/host/workspace";
import { makeTempDir, removeTempDirs, startTestController, waitFor, writeFiles, type TestController, type TestEnv } from "./helpers";

const GIT_ENV = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };
const ENTRY = join(import.meta.dir, "..", "src", "index.ts");

function git(cwd: string, ...args: string[]): string {
  const result = Bun.spawnSync(["git", "-c", "user.name=Me", "-c", "user.email=me@example.invalid", "-c", "protocol.file.allow=always", ...args], { cwd, env: GIT_ENV });
  if (!result.success) throw new Error(`git ${args.join(" ")}: ${result.stderr.toString()}`);
  return result.stdout.toString();
}

async function cli(env: TestEnv, ...args: string[]): Promise<{ code: number | null; json: Record<string, unknown> }> {
  const lines: string[] = [];
  const code = await runCli(["host", "workspace", ...args, "--json"], { env, output: { out: (text) => lines.push(text), err: () => {} } });
  return { code, json: lines[0] ? JSON.parse(lines[0]) : {} };
}

async function freePort(): Promise<string> {
  const probe = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address() as { port: number };
  await new Promise((resolve) => probe.close(resolve));
  return String(port);
}

let t: TestController;
let home: string;

beforeEach(async () => {
  home = realpathSync(makeTempDir("safety-home"));
  t = await startTestController({ workspace: join(home, ".local", "ws"), env: { TESSERACT_RUNTIME: "host", HOME: home } });
});
afterEach(() => t.stop());
const stopAfter = async () => {
  await t.stop();
};
afterAll(removeTempDirs);

const open = async (name: string, path: string) => (await t.json<{ project: { id: string } }>("POST", "/v1/projects", { name, path })).body.project.id;

describe("single instance", () => {
  test("a second serve exits before touching the live database, whatever its bind address", async () => {
    await stopAfter();
    const env = { ...process.env, HOME: home, XDG_DATA_HOME: undefined, TESSERACT_HOST_WORKSPACE: undefined, TESSERACT_HOST_WORKSPACE_PUBLIC_URL: undefined, TESSERACT_HOST_SHELL_PUBLIC_URL: undefined, SHELL: "/bin/sh", TESSERACT_LOG_LEVEL: "error" };
    const spawn = (bind: string, port: string) =>
      Bun.spawn([process.execPath, ENTRY, "host", "workspace", "serve", "--bind", bind, "--port", port], { env, stdout: "ignore", stderr: "pipe" });
    const port = await freePort();
    const first = spawn("127.0.0.1", port);
    let second: ReturnType<typeof spawn> | null = null;
    let third: ReturnType<typeof spawn> | null = null;
    try {
      await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/v1/health`)).ok, 15_000);
      const config = loadHostWorkspaceConfig({ HOME: home }, { bind: "127.0.0.1" });
      const db = new Database(config.dbPath);
      db.run("INSERT INTO agent_runs (id, prompt, state, started_at) VALUES ('run_live', 'p', 'running', '2026-01-01T00:00:00.000Z')");
      second = spawn("127.0.0.2", await freePort());
      const code = await Promise.race([second.exited, Bun.sleep(10_000).then(() => "still running")]);
      expect(code).toBe(3);
      expect(await new Response(second.stderr).text()).toContain("already running");
      expect(db.query<{ state: string }, []>("SELECT state FROM agent_runs WHERE id = 'run_live'").get()?.state).toBe("running");
      db.close();
      const pairing = await cli({ HOME: home, PATH: "" }, "pair");
      expect(pairing.json.running).toEqual({ bind: "127.0.0.1", port: Number(port), publicUrl: `http://127.0.0.1:${port}` });

      first.kill("SIGKILL");
      await first.exited;
      const next = await freePort();
      third = spawn("127.0.0.1", next);
      await waitFor(async () => (await fetch(`http://127.0.0.1:${next}/v1/health`)).ok, 15_000);
      expect((await cli({ HOME: home, PATH: "" }, "stop")).json).toEqual({ stopped: true });
      expect(await third.exited).toBe(0);
    } finally {
      for (const child of [first, second, third]) child?.kill("SIGKILL");
    }
  }, 60_000);
});

describe("stale pid file", () => {
  test("never signals an unrelated process and never trusts its bind", async () => {
    await stopAfter();
    const env = { HOME: home, PATH: "", TESSERACT_HOST_WORKSPACE_PORT: "7999" };
    const config = loadHostWorkspaceConfig(env, {}, false);
    mkdirSync(config.dataDir, { recursive: true });
    const bystander = Bun.spawn(["sleep", "60"]);
    try {
      const write = () => {
        writeFileSync(join(config.dataDir, "serve.pid"), `${bystander.pid}\n`);
        writeFileSync(join(config.dataDir, "serve.bind"), JSON.stringify({ bind: "127.0.0.9", port: 7001 }));
      };
      write();
      const pairing = await cli(env, "pair");
      expect(pairing.json.localUrl).toBe("http://127.0.0.1:7999");
      expect(pairing.json.running).toBeNull();
      write();
      expect(stopWorkspace(config)).toBe(false);
      await Bun.sleep(100);
      expect(bystander.exitCode).toBeNull();
      expect(bystander.signalCode).toBeNull();
    } finally {
      bystander.kill("SIGKILL");
    }
  });
});

describe("host workspace add --id", () => {
  test("never re-points a live link; the next free id is reported and kept", async () => {
    await stopAfter();
    const env = { HOME: home };
    for (const name of ["a", "b"]) writeFiles(home, { [`${name}/f.txt`]: name });
    const a = join(home, "a");
    const b = join(home, "b");
    expect((await cli(env, "add", a, "--id", "app")).json).toMatchObject({ id: "app", created: true });
    expect((await cli(env, "add", b, "--id", "app")).json).toEqual({ id: "app-2", path: b, created: true });
    expect((await cli(env, "add", b, "--id", "app")).json).toEqual({ id: "app-2", path: b, created: false });
    expect(realpathSync(join(loadHostWorkspaceConfig(env, {}, false).projectsDir, "app"))).toBe(a);
  });

  test("does not bring back a project the user removed until the user adds it", async () => {
    const path = join(home, "mine");
    writeFiles(home, { "mine/a.txt": "a" });
    const env = { HOME: home, TESSERACT_HOST_WORKSPACE: t.config.workspace };
    const id = await open("mine", path);
    expect((await t.json("DELETE", `/v1/projects/${id}`)).status).toBe(200);
    const skipped = await cli(env, "add", path, "--id", "synced");
    expect(skipped).toEqual({ code: 0, json: { id: "synced", path, created: false, skipped: "removed" } });
    expect((await cli(env, "add", path, "--id", id)).json.skipped).toBe("removed");
    expect(existsSync(join(t.config.projectsDir, "synced"))).toBe(false);

    expect(await open("mine", path)).toBe(id);
    expect((await cli(env, "add", path, "--id", "synced")).json).toEqual({ id: "synced", path, created: true });
    for (const each of [id, "synced"]) await t.json("DELETE", `/v1/projects/${each}`);
    expect((await cli(env, "add", path)).json).toEqual({ id: "mine", path, created: true });
    expect((await cli(env, "add", path, "--id", "synced")).json).toMatchObject({ created: true });
    await t.json("DELETE", "/v1/projects/synced");
    expect((await cli(env, "add", path, "--id", "synced", "--restore")).json).toEqual({ id: "synced", path, created: true });
    await stopAfter();
  });
});

describe("projects root outside the home", () => {
  test("is a second allowed root with working parents; escapes are still refused", async () => {
    await stopAfter();
    const drive = realpathSync(makeTempDir("drive"));
    writeFiles(drive, { "Projects/work/app/a.txt": "a", "other/b.txt": "b" });
    symlinkSync(join(drive, "Projects"), join(home, "Projects"));
    symlinkSync(join(drive, "other"), join(drive, "Projects", "escape"));
    t = await startTestController({ workspace: join(home, ".local", "ws"), env: { TESSERACT_RUNTIME: "host", HOME: home } });
    const root = join(drive, "Projects");
    const list = (path?: string) => t.json<HostFolders>("GET", `/v1/host/folders${path ? `?path=${encodeURIComponent(path)}` : ""}`);
    expect((await list()).body.entries).toEqual([{ name: "Projects", path: root, git: false, projectId: null }]);
    const top = await list(join(home, "Projects"));
    expect(top.body).toMatchObject({ path: root, parent: home, home, root });
    expect(top.body.entries.map((entry) => entry.name)).toEqual(["work"]);
    expect((await list(join(root, "work"))).body).toMatchObject({ parent: root, root });
    for (const path of [drive, join(drive, "other"), join(root, "escape"), `${root}/../other`]) expect((await list(path)).status).toBe(403);
    expect(await open("app", join(root, "work", "app"))).toBe("app");
    expect((await t.json("POST", "/v1/projects", { name: "x", path: join(root, "escape") })).status).toBe(403);
    expect((await t.json("POST", "/v1/projects", { name: "made" })).status).toBe(201);
    expect(existsSync(join(root, "made", ".git"))).toBe(true);
    await stopAfter();
  });

  test("a root elsewhere is listed in the home under its own name", async () => {
    await stopAfter();
    const drive = realpathSync(makeTempDir("drive"));
    mkdirSync(join(drive, "repos"));
    t = await startTestController({ workspace: join(home, ".local", "ws"), env: { TESSERACT_RUNTIME: "host", HOME: home, TESSERACT_PROJECTS_ROOT: join(drive, "repos") } });
    const { body } = await t.json<HostFolders>("GET", "/v1/host/folders");
    expect(body.root).toBe(home);
    expect(body.entries).toEqual([{ name: "repos", path: join(drive, "repos"), git: false, projectId: null }]);
    await stopAfter();
  });
});

describe("git scope", () => {
  test("a linked subfolder never reports or commits the enclosing repository", async () => {
    git(home, "init", "-q");
    writeFiles(home, { ".bashrc": "x", "code/app/a.txt": "a" });
    git(home, "add", ".bashrc");
    const id = await open("app", join(home, "code", "app"));
    expect((await t.json("GET", `/v1/projects/${id}/git`)).status).toBe(404);
    expect((await t.json<{ git: unknown }>("GET", `/v1/projects/${id}`)).body.git).toBeNull();
    expect((await t.json("POST", `/v1/projects/${id}/git`, { action: "commit", message: "m" })).status).toBe(409);
    expect(git(home, "status", "--porcelain", "--", ".bashrc").trim()).toBe("A  .bashrc");
    expect(() => git(home, "rev-parse", "-q", "--verify", "HEAD")).toThrow();
    await stopAfter();
  });

  test("a worktree whose toplevel is above the project only touches the project", async () => {
    const outer = join(home, "outer");
    const app = join(outer, "app");
    writeFiles(outer, { "outside.txt": "o", "app/a.txt": "a" });
    git(app, "init", "-q");
    git(app, "config", "user.name", "Me");
    git(app, "config", "user.email", "me@example.invalid");
    git(app, "config", "core.worktree", outer);
    git(app, "add", join(outer, "outside.txt"));
    const id = await open("app", app);
    const details = (await t.json<GitDetails>("GET", `/v1/projects/${id}/git`)).body;
    expect(details.files.filter((file) => file.path.includes("outside"))).toEqual([]);
    const commit = await t.json("POST", `/v1/projects/${id}/git`, { action: "commit", message: "only app" });
    expect(commit.status, JSON.stringify(commit.body)).toBe(200);
    expect(git(app, "ls-tree", "-r", "--full-tree", "--name-only", "HEAD")).not.toContain("outside.txt");
    expect(git(app, "diff", "--cached", "--name-only")).toContain("outside.txt");
    await stopAfter();
  });

  test("inherited GIT_DIR of the daemon is ignored", async () => {
    writeFiles(home, { "plain/a.txt": "a", "repo/a.txt": "a" });
    git(join(home, "repo"), "init", "-q");
    const id = await open("plain", join(home, "plain"));
    process.env.GIT_DIR = join(home, "repo", ".git");
    try {
      expect((await t.json("GET", `/v1/projects/${id}/git`)).status).toBe(404);
    } finally {
      delete process.env.GIT_DIR;
    }
    await stopAfter();
  });
});

describe("storage clear", () => {
  const clear = (id: string) => t.json<ProjectStorage>("POST", `/v1/projects/${id}/storage/clear`, {});

  test("ignores an enclosing repository's ignore rules", async () => {
    git(home, "init", "-q");
    writeFiles(home, { ".gitignore": "*", "app/build/keep.txt": "k", "app/node_modules/x.js": "x" });
    const id = await open("app", join(home, "app"));
    expect((await clear(id)).status).toBe(200);
    expect(existsSync(join(home, "app", "build", "keep.txt"))).toBe(true);
    expect(existsSync(join(home, "app", "node_modules"))).toBe(false);
    await stopAfter();
  });

  test("keeps folders with a repository, tracked files or another linked project", async () => {
    const app = join(home, "app");
    writeFiles(app, {
      ".gitignore": "node_modules\nbuild\ndist\ncoverage\n",
      "node_modules/dep/index.js": "x",
      "build/vendored/a.txt": "a",
      "dist/tracked.txt": "t",
      "dist/other.txt": "o",
      "coverage/linked/b.txt": "b",
    });
    git(app, "init", "-q");
    git(app, "add", "-f", "dist/tracked.txt");
    git(join(app, "build", "vendored"), "init", "-q");
    const id = await open("app", app);
    await open("linked", join(app, "coverage", "linked"));
    expect((await clear(id)).status).toBe(200);
    expect(existsSync(join(app, "node_modules"))).toBe(false);
    for (const path of ["build/vendored/a.txt", "dist/tracked.txt", "dist/other.txt", "coverage/linked/b.txt"]) expect(`${path} ${existsSync(join(app, path))}`).toBe(`${path} true`);
    await stopAfter();
  });

  test("an unreadable or foreign git repository keeps everything", async () => {
    const app = join(home, "app");
    writeFiles(app, { ".git": "gitdir: /nonexistent", "node_modules/x.js": "x" });
    const id = await open("app", app);
    await clear(id);
    expect(existsSync(join(app, "node_modules", "x.js"))).toBe(true);
    await stopAfter();
  });

  test("refuses while a nested or enclosing linked project is busy", async () => {
    writeFiles(home, { "mono/node_modules/x.js": "x", "mono/packages/web/node_modules/y.js": "y" });
    const outer = await open("mono", join(home, "mono"));
    const inner = await open("web", join(home, "mono", "packages", "web"));
    const started = await t.json("POST", "/v1/processes", { projectId: inner, command: ["sleep", "30"] });
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    expect((await clear(outer)).status).toBe(409);
    expect(existsSync(join(home, "mono", "node_modules", "x.js"))).toBe(true);
    await stopAfter();
  });

  test("never follows symlinks out of the project", async () => {
    writeFiles(home, { "elsewhere/precious.txt": "p", "app/node_modules/x.js": "x" });
    symlinkSync(join(home, "elsewhere"), join(home, "app", "node_modules", "link"));
    symlinkSync(join(home, "elsewhere"), join(home, "app", ".venv"));
    const id = await open("app", join(home, "app"));
    expect((await clear(id)).status).toBe(200);
    expect(existsSync(join(home, "app", "node_modules"))).toBe(false);
    expect(readFileSync(join(home, "elsewhere", "precious.txt"), "utf8")).toBe("p");
    await stopAfter();
  });
});

describe("dangling links", () => {
  test("are kept when a project of that name is created or opened, and can be deleted", async () => {
    const gone = join(home, "unmounted");
    mkdirSync(gone);
    const id = await open("ghost", gone);
    rmSync(gone, { recursive: true });
    const created = await t.json<{ project: { id: string } }>("POST", "/v1/projects", { name: "ghost" });
    expect(created.body.project.id).toBe("ghost-2");
    writeFiles(home, { "x/a.txt": "a" });
    expect(await open("ghost", join(home, "x"))).toBe("ghost-3");
    expect(readlinkSync(join(t.config.projectsDir, "ghost"))).toBe(gone);
    const removed = await t.json("DELETE", `/v1/projects/${id}`);
    expect(removed).toEqual({ status: 200, body: { id: "ghost", trashPath: gone } });
    expect(() => readlinkSync(join(t.config.projectsDir, "ghost"))).toThrow();
    expect((await t.json("DELETE", `/v1/projects/${id}`)).status).toBe(404);
    await stopAfter();
  });
});
