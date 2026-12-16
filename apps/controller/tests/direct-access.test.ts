import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { TesseractClient } from "@tesseract/client";
import {
  AppRunSchema,
  CreateProjectResponseSchema,
  DeletedProjectSchema,
  SandboxAndroidStatusSchema,
  SandboxIosStatusSchema,
  type AppRun,
  type EmulatorInfo,
  type HostFolders,
  type IosLinkSandboxMessage,
  type RunTargetInfo,
  type RuntimeList,
  type SimDevice,
} from "@tesseract/protocol";
import { runCli } from "../src/cli/commands";
import { loadConfig } from "../src/config";
import { projectOfPath } from "../src/core/project-links";
import { hostWorkspaceAccess, loadHostWorkspaceConfig, localWorkspaceLink } from "../src/host/workspace";
import { ANDROID_LINK_MESSAGES } from "../src/services/android-link";
import { IOS_SANDBOX_MESSAGES } from "../src/services/ios-link";
import { installFixture, makeTempDir, removeTempDirs, startTestController, TEST_TOKEN, waitFor, writeFiles, type TestController, type WsClient } from "./helpers";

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
    expect(localWorkspaceLink(env)).toBeNull();

    const child = Bun.spawn([process.execPath, join(import.meta.dir, "..", "src", "index.ts"), "host", "workspace", "serve"], { env, stdout: "ignore", stderr: "pipe" });
    try {
      await waitFor(async () => (await fetch(`http://127.0.0.1:${port}/v1/health`)).ok, 15_000);
      expect((await pair()).localUrl).toBe(`http://127.0.0.1:${port}`);
      expect(localWorkspaceLink(env)).toEqual({ sandboxUrl: `http://127.0.0.1:${port}`, token: hostWorkspaceAccess(env)!.token });
      expect(await runCli(["host", "workspace", "stop", "--json"], { env, output: { out: () => {}, err: () => {} } })).toBe(0);
      expect(await child.exited).toBe(0);
    } finally {
      child.kill("SIGKILL");
      rmSync(bare, { recursive: true, force: true });
    }
  }, 30_000);
});

describe("emulator and Simulator on direct access", () => {
  const EMULATOR: EmulatorInfo = {
    state: "running",
    avd: "Pixel_9",
    serial: "emulator-5554",
    managed: true,
    isolated: false,
    width: 1080,
    height: 2400,
    startedAt: "2026-12-01T10:00:00.000Z",
    error: null,
  };
  const BOOTED: SimDevice = { udid: "A1B2C3D4-E5F6-4789-A0B1-C2D3E4F5A6B7", name: "iPhone 17", runtime: "iOS 26.0", state: "booted", widthPt: 402, heightPt: 874, scale: 3, error: null };
  let host: TestController;
  let adbDir: string;
  let tunnelPort: number;
  const sockets: WsClient[] = [];

  const target = async (name: string) => (await host.json<RunTargetInfo[]>("GET", "/v1/projects/expo/run-targets")).body.find((entry) => entry.target === name)!;
  const runOf = async (id: string) => (await host.json<AppRun>("GET", `/v1/app-runs/${id}`)).body;
  const ready = (id: string) => waitFor(async () => ((await runOf(id)).state === "ready" ? runOf(id) : null), 15_000);
  const adbCalls = () => (existsSync(join(adbDir, "adb.log")) ? readFileSync(join(adbDir, "adb.log"), "utf8") : "");
  async function link(path: string, local = true): Promise<WsClient> {
    const socket = await host.socket(path);
    sockets.push(socket);
    socket.send({ type: "hello", hostId: "this-mac", version: "1.0.0", ...(local ? { local: true } : {}) });
    return socket;
  }

  beforeAll(async () => {
    const repo = realpathSync(makeTempDir("direct-expo"));
    writeFiles(repo, {
      "package.json": JSON.stringify({ name: "expo", dependencies: { expo: "54.0.0" } }),
      "bun.lock": "{}",
      "node_modules/expo/package.json": JSON.stringify({ name: "expo", version: "54.0.3" }),
    });
    mkdirSync(join(repo, "node_modules", ".bin"), { recursive: true });
    installFixture(join(repo, "node_modules", ".bin"), "fake-expo.ts", "expo");
    adbDir = makeTempDir("direct-adb");
    const probe = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
    tunnelPort = probe.port;
    probe.stop(true);
    host = await startTestController({
      workspace: join(makeTempDir("direct-devices"), "ws"),
      env: { TESSERACT_RUNTIME: "host", HOME: home, TESSERACT_ADB: installFixture(adbDir, "fake-adb.sh", "adb"), TESSERACT_ADB_TUNNEL_PORT: String(tunnelPort), TESSERACT_EMULATOR_ALLOW_UNISOLATED: "0" },
      controller: { androidLink: { pingIntervalMs: 100, reconnectIntervalMs: 300 }, appRuns: { readyPollMs: 50 } },
    });
    mkdirSync(host.config.projectsDir, { recursive: true });
    symlinkSync(repo, join(host.config.projectsDir, "expo"));
  });

  afterAll(async () => {
    for (const socket of sockets) socket.close();
    await host.stop();
  });

  test("before the host daemon links, the run targets say what to do on this computer", async () => {
    expect(await target("expo-android")).toMatchObject({ available: false, reason: ANDROID_LINK_MESSAGES.notLinkedLocal });
    expect(await target("expo-ios")).toMatchObject({ available: false, reason: IOS_SANDBOX_MESSAGES.notLinkedLocal });
  });

  test("a local Android link uses the emulator's own serial: no tunnel, no isolation, started on request", async () => {
    const android = await link("/v1/android/link");
    android.send({ type: "emulator", emulator: { ...EMULATOR, state: "stopped", serial: null } });
    await waitFor(async () => (await target("expo-android")).available);

    const started = await host.json<AppRun>("POST", "/v1/projects/expo/app-runs", { target: "expo-android" });
    expect(started.status).toBe(201);
    const request = await android.waitFor<{ type: string; requestId: string }>((message) => message.type === "start");
    android.send({ type: "started", requestId: request.requestId, ok: true, error: null });
    writeFileSync(join(adbDir, "adb.devices"), "emulator-5554\n");
    android.send({ type: "emulator", emulator: EMULATOR });
    const run = await ready(started.body.id);
    expect(run.viewer).toEqual({ kind: "android", serial: "emulator-5554" });
    const logs = JSON.stringify((await host.json("GET", `/v1/processes/${run.processIds[0]}/logs`)).body);
    expect(logs).toContain("ANDROID_SERIAL: emulator-5554");

    const status = SandboxAndroidStatusSchema.parse((await host.json("GET", "/v1/android")).body);
    expect(status).toEqual({ linked: true, local: true, hostId: "this-mac", emulator: EMULATOR, adbSerial: "emulator-5554", adbConnected: true, shared: [] });
    expect(adbCalls()).not.toContain("connect");
    const tunnel = await Bun.connect({ hostname: "127.0.0.1", port: tunnelPort, socket: { data() {} } }).then(
      (socket) => (socket.end(), true),
      () => false,
    );
    expect(tunnel).toBe(false);
    await host.json("DELETE", `/v1/app-runs/${run.id}`);

    android.send({ type: "emulator", emulator: { ...EMULATOR, state: "stopped" } });
    android.send({ type: "devices", devices: [{ serial: "emulator-5556", model: "Pixel Tablet" }] });
    writeFileSync(join(adbDir, "adb.devices"), "emulator-5556\n");
    const shared = await waitFor(async () => {
      const body = SandboxAndroidStatusSchema.parse((await host.json("GET", "/v1/android")).body);
      return body.shared.length ? body : null;
    });
    expect(shared).toMatchObject({ local: true, adbSerial: null, shared: [{ serial: "emulator-5556", adbSerial: "emulator-5556", adbConnected: true }] });
  });

  test("a local iOS link opens runs on the Simulator without Mac listeners", async () => {
    const ios = await link("/v1/ios/link");
    await ios.waitFor((message: { type: string }) => message.type === "runs");
    ios.send({ type: "simulator", available: true, booted: BOOTED });
    await waitFor(async () => (await target("expo-ios")).available);

    const run = AppRunSchema.parse((await host.json("POST", "/v1/projects/expo/app-runs", { target: "expo-ios" })).body);
    const open = await ios.waitFor<IosLinkSandboxMessage>((message) => message.type === "openUrl", 15_000);
    expect(open).toMatchObject({ url: `exp://127.0.0.1:${run.port}` });
    ios.send({ type: "result", requestId: (open as { requestId: string }).requestId, ok: true, error: null });
    expect((await ready(run.id)).viewer).toEqual({ kind: "ios", udid: BOOTED.udid });
    expect(SandboxIosStatusSchema.parse((await host.json("GET", "/v1/ios")).body)).toMatchObject({ linked: true, local: true, tunnels: [], runs: [{ port: run.port }] });
    await host.json("DELETE", `/v1/app-runs/${run.id}`);
  });

  test("a link from another computer is not local, even on a host-runtime controller", async () => {
    const android = await link("/v1/android/link", false);
    android.send({ type: "emulator", emulator: EMULATOR });
    await waitFor(async () => (await host.json<{ hostId: string | null; emulator: EmulatorInfo | null }>("GET", "/v1/android")).body.emulator?.state === "running");
    expect(SandboxAndroidStatusSchema.parse((await host.json("GET", "/v1/android")).body)).toMatchObject({ local: false, adbSerial: `127.0.0.1:${tunnelPort}` });
    expect(await target("expo-android")).toMatchObject({ available: false, reason: ANDROID_LINK_MESSAGES.notIsolated });
  });
});
