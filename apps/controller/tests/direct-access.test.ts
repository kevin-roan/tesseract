import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { TesseractClient } from "@tesseract/client";
import { CreateProjectResponseSchema, DeletedProjectSchema, type HostFolders, type RuntimeList } from "@tesseract/protocol";
import { runCli } from "../src/cli/commands";
import { loadConfig } from "../src/config";
import { projectOfPath } from "../src/core/project-links";
import { loadHostWorkspaceConfig } from "../src/host/workspace";
import { makeTempDir, removeTempDirs, startTestController, TEST_TOKEN, waitFor, writeFiles, type TestController } from "./helpers";

let t: TestController;
let sandbox: TestController;
let home: string;
let outside: string;
let root: string;

const create = (body: unknown) => t.json<{ error: { message: string } }>("POST", "/v1/projects", body);
const folders = (path?: string) => t.json<HostFolders>("GET", `/v1/host/folders${path === undefined ? "" : `?path=${encodeURIComponent(path)}`}`);
const entry = (id: string) => join(t.config.projectsDir, id);
const git = (cwd: string, ...args: string[]) => {
  const result = Bun.spawnSync(["git", "-c", "user.name=Me", "-c", "user.email=me@example.invalid", ...args], { cwd });
  if (!result.success) throw new Error(result.stderr.toString());
};

beforeAll(async () => {
  home = realpathSync(makeTempDir("direct-home"));
  outside = realpathSync(makeTempDir("direct-outside"));
  root = join(home, "Projects");
  writeFiles(outside, { "secret/s.txt": "s" });
  writeFiles(home, { "code/app/package.json": "{}", "code/app/.git/HEAD": "ref: x", "code/plain/a.txt": "a", "code/.hidden/a.txt": "a", "code/file.txt": "x", "Projects/.keep": "" });
  symlinkSync(join(outside, "secret"), join(home, "code", "escape"));
  symlinkSync(join(home, "code", "app"), join(home, "code", "alias"));
  t = await startTestController({ workspace: join(home, ".local", "share", "ws"), env: { TESSERACT_RUNTIME: "host", HOME: home } });
  sandbox = await startTestController({ env: { HOME: home } });
});

afterAll(async () => {
  await t.stop();
  await sandbox.stop();
  removeTempDirs();
});

describe("projectsRoot", () => {
  test("is the variable, else ~/Projects when it exists, else ~/tesseract", () => {
    const bare = makeTempDir("bare");
    expect(loadConfig({ HOME: bare }).projectsRoot).toBe(join(bare, "tesseract"));
    expect(loadConfig({ HOME: home }).projectsRoot).toBe(root);
    expect(loadConfig({ HOME: home, TESSERACT_PROJECTS_ROOT: "/srv/p" }).projectsRoot).toBe("/srv/p");
    expect(() => loadConfig({ HOME: home, TESSERACT_PROJECTS_ROOT: "rel" })).toThrow(/absolute/);
  });
});

describe("GET /v1/host/folders", () => {
  test("starts at the home and lists visible directories", async () => {
    const { status, body } = await folders();
    expect(status).toBe(200);
    expect(body).toMatchObject({ path: home, parent: null, home });
    expect(body.entries.map((item) => item.name)).toEqual(["code", "Projects"]);
  });

  test("marks repositories, resolves inner links and drops links that leave the home", async () => {
    const client = new TesseractClient({ baseUrl: t.baseUrl, token: TEST_TOKEN });
    const body = await client.hostFolders(join(home, "code"));
    expect(body.parent).toBe(home);
    expect(body.entries).toEqual([
      { name: "alias", path: join(home, "code", "app"), git: true, projectId: null },
      { name: "app", path: join(home, "code", "app"), git: true, projectId: null },
      { name: "plain", path: join(home, "code", "plain"), git: false, projectId: null },
    ]);
  });

  test("refuses everything outside the home, missing folders, files and relative paths", async () => {
    expect((await folders("/")).status).toBe(403);
    expect((await folders(outside)).status).toBe(403);
    expect((await folders(`${home}/code/../../`)).status).toBe(403);
    expect((await folders(`${home}x`)).status).toBe(404);
    expect((await folders(join(home, "code", "escape"))).status).toBe(403);
    expect((await folders(join(home, "nope"))).status).toBe(404);
    expect((await folders(join(home, "code", "file.txt"))).status).toBe(400);
    expect((await folders("code")).status).toBe(400);
  });

  test("needs the token and the host runtime", async () => {
    expect((await fetch(`${t.baseUrl}/v1/host/folders`)).status).toBe(401);
    expect((await sandbox.json("GET", "/v1/host/folders")).status).toBe(400);
  });
});

describe("POST /v1/projects with path", () => {
  test("links in place, is idempotent and suffixes another folder of the same name", async () => {
    const path = join(home, "code", "app");
    const first = await create({ name: "app", path });
    expect(first.status).toBe(201);
    expect(CreateProjectResponseSchema.parse(first.body).project).toMatchObject({ id: "app", path, runtime: "host" });
    expect(lstatSync(entry("app")).isSymbolicLink()).toBe(true);
    expect(CreateProjectResponseSchema.parse((await create({ name: "again", path })).body).project.id).toBe("app");
    const other = await create({ name: "app", path: join(home, "code", "plain") });
    expect(CreateProjectResponseSchema.parse(other.body).project.id).toBe("app-2");
    expect((await folders(join(home, "code"))).body.entries.find((item) => item.name === "app")?.projectId).toBe("app");
  });

  test("refuses the home, the workspace, files, links out of the home and traversal", async () => {
    expect((await create({ name: "x", path: home })).status).toBe(400);
    expect((await create({ name: "x", path: t.config.projectsDir })).status).toBe(400);
    expect((await create({ name: "x", path: join(home, ".local") })).status).toBe(400);
    expect((await create({ name: "x", path: join(home, "code", "file.txt") })).status).toBe(400);
    expect((await create({ name: "x", path: outside })).status).toBe(403);
    expect((await create({ name: "x", path: join(home, "code", "escape") })).status).toBe(403);
    expect((await create({ name: "x", path: `${home}/code/../../` })).status).toBe(403);
    expect((await create({ name: "x", path: join(home, "nope") })).status).toBe(404);
    expect(existsSync(entry("x"))).toBe(false);
  });

  test("is refused by a sandbox", async () => {
    expect((await sandbox.json("POST", "/v1/projects", { name: "x", path: join(home, "code", "app") })).status).toBe(400);
  });
});

describe("POST /v1/projects", () => {
  test("creates a git repository under the projects root", async () => {
    const { status, body } = await create({ name: "Fresh App" });
    expect(status).toBe(201);
    expect(CreateProjectResponseSchema.parse(body).project).toMatchObject({ id: "fresh-app", path: join(root, "fresh-app") });
    expect(existsSync(join(root, "fresh-app", ".git"))).toBe(true);
    expect((await create({ name: "Fresh App" })).status).toBe(409);
  });

  test("takes an empty directory but never one with files, a file or a link", async () => {
    mkdirSync(join(root, "empty"));
    expect((await create({ name: "empty" })).status).toBe(201);
    writeFiles(root, { "full/keep.txt": "keep" });
    const full = await create({ name: "full" });
    expect(full.status).toBe(409);
    expect(full.body.error.message).toContain("not empty");
    expect(readFileSync(join(root, "full", "keep.txt"), "utf8")).toBe("keep");
    writeFileSync(join(root, "afile"), "x");
    expect((await create({ name: "afile" })).status).toBe(409);
    symlinkSync(outside, join(root, "alink"));
    expect((await create({ name: "alink" })).status).toBe(409);
    for (const id of ["full", "afile", "alink"]) expect(existsSync(entry(id))).toBe(false);
  });

  test("an unusable projects root is a 503", async () => {
    const previous = t.config.projectsRoot;
    t.config.projectsRoot = join(root, "afile");
    const { status } = await create({ name: "blocked" });
    t.config.projectsRoot = previous;
    expect(status).toBe(503);
    expect(existsSync(entry("blocked"))).toBe(false);
  });

  test("clones, and removes the link and the empty directory when the clone fails", async () => {
    const source = join(home, "source");
    mkdirSync(source);
    git(source, "init", "-q");
    writeFiles(source, { "README.md": "hi" });
    git(source, "add", ".");
    git(source, "commit", "-qm", "first");
    const ok = await create({ name: "cloned", gitUrl: `file://${source}` });
    if (ok.status === 400) throw new Error(ok.body.error.message);
    expect(CreateProjectResponseSchema.parse(ok.body).processId).toBeString();
    await waitFor(() => existsSync(join(root, "cloned", "README.md")));

    expect((await create({ name: "broken", gitUrl: `file://${home}/missing.git` })).status).toBe(201);
    await waitFor(() => !existsSync(join(root, "broken")) && !existsSync(entry("broken")));
    expect((await t.json("GET", "/v1/projects/broken")).status).toBe(404);
  });
});

describe("DELETE /v1/projects/:id", () => {
  test("removes only the link", async () => {
    const path = join(home, "code", "plain");
    const { status, body } = await t.json("DELETE", "/v1/projects/app-2");
    expect(status).toBe(200);
    expect(DeletedProjectSchema.parse(body)).toEqual({ id: "app-2", trashPath: path });
    expect(existsSync(entry("app-2"))).toBe(false);
    expect(readFileSync(join(path, "a.txt"), "utf8")).toBe("a");
  });
});

describe("host runtime isolation from the user's desktop", () => {
  test("never offers a display, a browser or the VNC bridge, even when something answers there", async () => {
    const rfb = createServer((socket) => socket.end("RFB 003.008\n")).listen(0, "127.0.0.1");
    await new Promise((resolve) => rfb.once("listening", resolve));
    t.config.vncPort = (rfb.address() as { port: number }).port;
    const display = await t.json<{ available: boolean; vnc: { available: boolean } }>("GET", "/v1/display");
    expect(display.body).toMatchObject({ available: false, vnc: { available: false } });
    expect((await t.json("GET", "/v1/display/screenshot")).status).toBe(503);
    expect((await t.json("GET", "/v1/display/windows")).status).toBe(503);
    expect((await t.json("GET", "/v1/display/browser")).body).toEqual({ available: false, tabs: [] });
    await expect(t.socket("/v1/display/vnc", "binary")).rejects.toThrow();
    const runtime = await t.json<RuntimeList>("GET", "/v1/runtime");
    expect(runtime.body.entries.filter((item) => item.kind === "browser" || item.kind === "vnc")).toEqual([]);
    rfb.close();
  });

  test("refuses to overwrite the user's Claude config and to sync", async () => {
    expect((await t.json("POST", "/v1/claude/import", {})).status).toBe(400);
    expect((await t.json("POST", "/v1/projects/app/sync/requests", { kind: "get" })).status).toBe(400);
    expect((await t.json("POST", "/v1/projects/app/sync/discard", {})).status).toBe(400);
    expect((await t.json("GET", "/v1/projects/app/sync/changes")).status).toBe(200);
  });

  test("read routes answer without the sandbox's tools", async () => {
    for (const path of ["status", "identity", "ports", "usage", "sessions", "context", "stt", "claude/auth", "claude/accounts", "android", "projects/app/run-targets", "projects/app/files", "builds", "inbox"]) {
      const { status } = await t.json("GET", `/v1/${path}`);
      expect(`${path} ${status}`).toBe(`${path} 200`);
    }
  });
});

describe("projectOfPath", () => {
  test("maps host paths to the innermost linked project", () => {
    expect(projectOfPath(t.config, join(home, "code", "app", "src"))).toBe("app");
    expect(projectOfPath(t.config, join(home, "code", "application"))).toBeNull();
    expect(projectOfPath(t.config, outside)).toBeNull();
    expect(projectOfPath({ ...t.config, runtime: "sandbox" }, join(home, "code", "app"))).toBeNull();
  });
});

describe("without Tailscale", () => {
  test("serve, pair and stop use loopback", async () => {
    const bare = makeTempDir("no-tailscale");
    const bin = join(bare, "bin");
    mkdirSync(bin);
    const probe = createServer().listen(0, "127.0.0.1");
    await new Promise((resolve) => probe.once("listening", resolve));
    const port = String((probe.address() as { port: number }).port);
    await new Promise((resolve) => probe.close(resolve));
    const env = { HOME: bare, PATH: bin, SHELL: "/bin/sh", TESSERACT_HOST_WORKSPACE_PORT: port };
    expect(loadHostWorkspaceConfig(env).host).toBe("127.0.0.1");

    const pair = async () => {
      const lines: string[] = [];
      expect(await runCli(["host", "workspace", "pair", "--json"], { env, output: { out: (text) => lines.push(text), err: () => {} } })).toBe(0);
      return JSON.parse(lines[0]!) as { localUrl: string };
    };
    expect((await pair()).localUrl).toBe(`http://127.0.0.1:${port}`);

    const child = Bun.spawn([process.execPath, join(import.meta.dir, "..", "src", "index.ts"), "host", "workspace", "serve"], { env, stdout: "ignore", stderr: "pipe" });
    try {
      await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/v1/health`)).ok, 15_000);
      expect((await pair()).localUrl).toBe(`http://127.0.0.1:${port}`);
      expect(await runCli(["host", "workspace", "stop", "--json"], { env, output: { out: () => {}, err: () => {} } })).toBe(0);
      expect(await child.exited).toBe(0);
    } finally {
      child.kill("SIGKILL");
      rmSync(bare, { recursive: true, force: true });
    }
  }, 30_000);
});
