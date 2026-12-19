import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HostAppRunLogsSchema, HostAppRunSchema, HostSessionSchema, TicketSchema, type HostAppRun } from "@tesseract/protocol";
import { createLogger, silentLogger, type LogLevel, type Logger } from "../src/core/logger";
import { groupAlive } from "../src/core/process-group";
import { HostAppRuns } from "../src/host/app-runs";
import { loadHostConfig } from "../src/host/config";
import { HostDisplay, type HostProcess } from "../src/host/display";
import { startHostShell, type HostShell } from "../src/host/server";
import { HostStateStore } from "../src/host/state";
import { makeTempDir, processGone, removeTempDirs, waitFor } from "./helpers";

const PIN = "482913";
const FAKE_FLUTTER = join(import.meta.dir, "host-run-integration-fake-flutter.sh");
const SECRET = "s3cr3t-api-key-value";

let shell: HostShell | null = null;
const cleanups: Array<() => Promise<unknown> | unknown> = [];

afterEach(async () => {
  await shell?.stop();
  shell = null;
  for (const cleanup of cleanups.splice(0)) await cleanup();
});
afterAll(() => removeTempDirs());

function capturingLogger(): { logger: Logger; lines: string[] } {
  const lines: string[] = [];
  return { logger: createLogger("debug", "test", (line: string, _level: LogLevel) => void lines.push(line)), lines };
}

function fakeProc(pid: number): HostProcess {
  return { pid, exited: new Promise(() => {}), kill: () => {} };
}

/** A real HostDisplay class whose X/VNC server is faked and whose "VNC" port is `vncPort` (an echo server in the bridge tests). */
function fakeDisplay(logger: Logger, vncPort = 5999): HostDisplay {
  return new HostDisplay(logger, {
    env: { PATH: "/usr/bin:/bin" },
    platform: "linux",
    which: (bin) => (bin === "Xvnc" || bin === "vncpasswd" ? `/usr/bin/${bin}` : null),
    spawn: () => fakeProc(2 ** 22 + 11),
    runFilter: async () => new Uint8Array([1, 2, 3]),
    displayTaken: (n) => n === 77,
    freePort: async () => vncPort,
    probe: async () => true,
    runtimeDir: () => makeTempDir("hri-display"),
  });
}

function flutterProject(root: string, name: string): string {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "pubspec.yaml"), "name: demo\ndependencies:\n  flutter:\n    sdk: flutter\n");
  return dir;
}

type Harness = { apps: HostAppRuns; root: string; project: string; out: string; lines: string[]; display: HostDisplay };

/** Real processes: the fake flutter script runs through the default spawn (a detached process group). */
function harness(extraEnv: Record<string, string> = {}, grace = 1_500): Harness {
  const root = makeTempDir("hri");
  const project = flutterProject(root, "demo");
  const out = join(root, "out");
  const { logger, lines } = capturingLogger();
  const display = fakeDisplay(logger);
  const apps = new HostAppRuns(display, logger, {
    env: { PATH: "/usr/bin:/bin", HOME: root, FAKE_FLUTTER_OUT: out, TESSERACT_HOST_SHELL_TOKEN: "host-token", WAYLAND_DISPLAY: "wayland-0", ...extraEnv },
    platform: "linux",
    projects: () => [{ id: "demo", path: project }],
    which: (bin) => (bin === "flutter" ? FAKE_FLUTTER : null),
    stopGraceMs: grace,
  });
  cleanups.push(() => apps.shutdown());
  return { apps, root, project, out, lines, display };
}

const readLines = (file: string) => readFileSync(file, "utf8").split("\n").filter((line) => line !== "");
const readPid = (file: string) => Number(readFileSync(file, "utf8").trim());

async function started(h: Harness, body: Parameters<HostAppRuns["start"]>[0]): Promise<HostAppRun> {
  const run = await h.apps.start(body);
  await waitFor(() => h.apps.get(run.id).state === "ready");
  return run;
}

describe("host app runs with a real (fake flutter) process", () => {
  test("passes defines and args in order, runs on the host display, hides host-shell secrets, becomes ready", async () => {
    const h = harness();
    const run = await started(h, {
      target: "flutter-linux",
      cwd: h.project,
      dartDefines: { API_BASE_URL: "http://localhost:8000/api/v1", MODE: "debug" },
      args: ["--debug", "--no-sound-null-safety"],
    });
    expect(HostAppRunSchema.safeParse(h.apps.get(run.id)).success).toBe(true);
    expect(h.apps.get(run.id)).toMatchObject({ state: "ready", viewer: { kind: "display" }, projectId: "demo", dir: null, error: null });
    const argv = readLines(join(h.out, "argv"));
    expect(argv).toEqual([
      "run",
      "--machine",
      "-d",
      "linux",
      "--dart-define=API_BASE_URL=http://localhost:8000/api/v1",
      "--dart-define=MODE=debug",
      "--debug",
      "--no-sound-null-safety",
    ]);
    const env = readFileSync(join(h.out, "env"), "utf8");
    expect(env).toContain("DISPLAY=:78\n");
    expect(env).toContain("GDK_BACKEND=x11\n");
    expect(env).toContain("WAYLAND_DISPLAY=\n");
    expect(env).toContain(`CWD=${h.project}\n`);
    expect(env).toContain("TOKEN=\n");
    expect(h.display.display).toBe(":78");
  });

  test("starts in a project sub-folder named by projectId + dir", async () => {
    const h = harness();
    const sub = flutterProject(h.project, "packages/app");
    const run = await started(h, { target: "flutter-linux", projectId: "demo", dir: "packages/app" });
    expect(h.apps.get(run.id).dir).toBe("packages/app");
    expect(readFileSync(join(h.out, "env"), "utf8")).toContain(`CWD=${sub}\n`);
  });

  test("masks secret define values in the daemon log", async () => {
    const h = harness();
    await started(h, { target: "flutter-linux", cwd: h.project, dartDefines: { API_KEY: SECRET, PUBLIC_URL: "http://x" } });
    const logged = h.lines.join("\n");
    expect(logged).toContain("host app run started");
    expect(logged).not.toContain(SECRET);
    expect(logged).toContain("API_KEY=***");
    expect(logged).toContain("PUBLIC_URL=http://x");
    // the real argv still carries the value
    expect(readLines(join(h.out, "argv"))).toContain(`--dart-define=API_KEY=${SECRET}`);
  });

  test("a second run of the same app is refused with 409 while the first lives, then allowed after stop", async () => {
    const h = harness();
    const first = await started(h, { target: "flutter-linux", cwd: h.project });
    await expect(h.apps.start({ target: "flutter-linux", cwd: h.project })).rejects.toMatchObject({ status: 409 });
    expect((await h.apps.stop(first.id)).state).toBe("stopped");
    const second = await started(h, { target: "flutter-linux", cwd: h.project });
    expect(second.id).not.toBe(first.id);
  });

  test("stop kills the whole process group, children included", async () => {
    const h = harness();
    const run = await started(h, { target: "flutter-linux", cwd: h.project });
    const pid = readPid(join(h.out, "pid"));
    const child = readPid(join(h.out, "child"));
    expect(processGone(pid)).toBe(false);
    expect(processGone(child)).toBe(false);
    const stopped = await h.apps.stop(run.id);
    expect(stopped).toMatchObject({ state: "stopped", viewer: null });
    expect(stopped.endedAt).not.toBeNull();
    await waitFor(() => processGone(pid) && processGone(child));
    expect(groupAlive(pid)).toBe(false);
  });

  test("stop escalates to SIGKILL when the app ignores SIGTERM", async () => {
    const h = harness({ FAKE_FLUTTER_IGNORE_TERM: "1" }, 300);
    const run = await started(h, { target: "flutter-linux", cwd: h.project });
    const pid = readPid(join(h.out, "pid"));
    const child = readPid(join(h.out, "child"));
    const began = Date.now();
    expect((await h.apps.stop(run.id)).state).toBe("stopped");
    expect(Date.now() - began).toBeGreaterThanOrEqual(250);
    await waitFor(() => processGone(pid) && processGone(child));
  });

  test("stop with SIGKILL is immediate", async () => {
    const h = harness({ FAKE_FLUTTER_IGNORE_TERM: "1" }, 30_000);
    const run = await started(h, { target: "flutter-linux", cwd: h.project });
    const pid = readPid(join(h.out, "pid"));
    const began = Date.now();
    expect((await h.apps.stop(run.id, "SIGKILL")).state).toBe("stopped");
    expect(Date.now() - began).toBeLessThan(5_000);
    await waitFor(() => processGone(pid));
  });

  test("shutdown stops every live run and its children", async () => {
    const h = harness();
    await started(h, { target: "flutter-linux", cwd: h.project });
    const pid = readPid(join(h.out, "pid"));
    const child = readPid(join(h.out, "child"));
    await h.apps.shutdown();
    expect(h.apps.list().every((run) => run.state === "stopped")).toBe(true);
    await waitFor(() => processGone(pid) && processGone(child));
  });

  test("a run that dies reports failed with the stderr tail, and its folder can start again", async () => {
    const h = harness({ FAKE_FLUTTER_FAIL: "1" });
    const run = await h.apps.start({ target: "flutter-linux", cwd: h.project });
    // app.started arrives before the failure, so the run was ready once and then exited
    const ended = await waitFor(() => (h.apps.get(run.id).endedAt ? h.apps.get(run.id) : null));
    expect(ended.state).toBe("exited");
    expect(ended.error).toContain("flutter exited with code 3");
    expect(ended.error).toContain("Error: boom");
    expect(ended.viewer).toBeNull();
    await expect(h.apps.start({ target: "flutter-linux", cwd: h.project })).resolves.toBeDefined();
  });

  test("confines the folder: symlink escape, `..`, absolute dir, outside cwd, non-Flutter folder", async () => {
    const h = harness();
    const outside = flutterProject(h.root, "outside");
    symlinkSync(outside, join(h.project, "escape"));
    mkdirSync(join(h.project, "plain"));
    await expect(h.apps.start({ target: "flutter-linux", cwd: join(h.project, "escape") })).rejects.toMatchObject({ status: 400 });
    await expect(h.apps.start({ target: "flutter-linux", projectId: "demo", dir: "escape" })).rejects.toMatchObject({ status: 400 });
    await expect(h.apps.start({ target: "flutter-linux", projectId: "demo", dir: "../outside" })).rejects.toMatchObject({ status: 400 });
    await expect(h.apps.start({ target: "flutter-linux", projectId: "demo", dir: "a/../../outside" })).rejects.toMatchObject({ status: 400 });
    await expect(h.apps.start({ target: "flutter-linux", projectId: "demo", dir: outside })).rejects.toMatchObject({ status: 400 });
    await expect(h.apps.start({ target: "flutter-linux", cwd: outside })).rejects.toMatchObject({ status: 400 });
    await expect(h.apps.start({ target: "flutter-linux", cwd: join(h.project, "plain") })).rejects.toThrow("not a Flutter project");
    await expect(h.apps.start({ target: "flutter-linux", projectId: "nope" })).rejects.toMatchObject({ status: 404 });
    expect(existsSync(join(h.out, "argv"))).toBe(false);
    expect(h.apps.list()).toEqual([]);
  });
});

describe("host run logs and actions", () => {
  test("logs keep stdout, stderr and system lines with a cursor, and mask secret define values", async () => {
    const h = harness();
    const run = await started(h, { target: "flutter-linux", cwd: h.project, dartDefines: { API_KEY: SECRET, PUBLIC_URL: "http://x" } });
    await waitFor(() => h.apps.logs(run.id).lines.some((line) => line.stream === "stderr"));
    const all = HostAppRunLogsSchema.parse(h.apps.logs(run.id));
    const text = all.lines.map((line) => line.text).join("\n");
    expect(text).not.toContain(SECRET);
    // the fake echoes its argv on stdout: the plain stdout line must be kept as stdout text, with the secret masked
    const launching = all.lines.find((line) => line.text.startsWith("Launching with:"));
    expect(launching).toMatchObject({ stream: "stdout" });
    expect(launching?.text).toContain("--dart-define=API_KEY=***");
    expect(launching?.text).toContain("--dart-define=PUBLIC_URL=http://x");
    expect(all.lines.find((line) => line.stream === "stderr")?.text).toBe("warning: something on stderr");
    expect(all.lines.map((line) => line.seq)).toEqual([...all.lines.map((line) => line.seq)].sort((a, b) => a - b));
    expect(all.next).toBe(all.lines.at(-1)?.seq ?? 0);
    expect(h.apps.logs(run.id, all.next)).toEqual({ lines: [], next: all.next });
    expect(h.apps.logs(run.id, all.lines[0]!.seq).lines.length).toBe(all.lines.length - 1);
  });

  test("reload and restart go through app.restart on stdin and return the run", async () => {
    const h = harness();
    const run = await started(h, { target: "flutter-linux", cwd: h.project });
    expect(h.apps.get(run.id).actions).toEqual(["reload", "restart"]);
    expect(await h.apps.action(run.id, "reload")).toMatchObject({ id: run.id, state: "ready" });
    await h.apps.action(run.id, "restart");
    const sent = readLines(join(h.out, "stdin")).map((line) => JSON.parse(line) as Array<{ id: number; method: string; params: { appId: string; fullRestart: boolean } }>);
    expect(sent.map((request) => request[0]!.method)).toEqual(["app.restart", "app.restart"]);
    expect(sent.map((request) => request[0]!.params.fullRestart)).toEqual([false, true]);
    expect(sent.every((request) => request[0]!.params.appId === "fake-app")).toBe(true);
    expect(new Set(sent.map((request) => request[0]!.id)).size).toBe(2);
  });

  test("an error answer from flutter is a 502, and actions on a stopped run are a 409", async () => {
    const h = harness({ FAKE_FLUTTER_RESTART_ERROR: "1" });
    const run = await started(h, { target: "flutter-linux", cwd: h.project });
    await expect(h.apps.action(run.id, "reload")).rejects.toMatchObject({ status: 502 });
    await h.apps.stop(run.id);
    expect(h.apps.get(run.id).actions).toEqual([]);
    await expect(h.apps.action(run.id, "reload")).rejects.toMatchObject({ status: 409 });
    await expect(h.apps.action("app_0000000000", "reload")).rejects.toMatchObject({ status: 404 });
  });

  test("a reload that is never answered times out with a 502 instead of hanging", async () => {
    const root = makeTempDir("hri-timeout");
    const project = flutterProject(root, "demo");
    const apps = new HostAppRuns(fakeDisplay(silentLogger), silentLogger, {
      env: { PATH: "/usr/bin:/bin", HOME: root, FAKE_FLUTTER_OUT: join(root, "out") },
      platform: "linux",
      projects: () => [{ id: "demo", path: project }],
      // a flutter that starts but never reads its stdin
      which: (bin) => (bin === "flutter" ? FAKE_FLUTTER : null),
      stopGraceMs: 1_000,
      requestTimeoutMs: 300,
      spawn: (argv, options) => {
        const proc = Bun.spawn([...argv], { cwd: options.cwd, env: { ...options.env, FAKE_FLUTTER_IGNORE_TERM: "" }, stdin: "pipe", stdout: "pipe", stderr: "pipe", detached: true });
        return { pid: proc.pid, stdout: proc.stdout, stderr: proc.stderr, exited: proc.exited, write: () => true };
      },
    });
    cleanups.push(() => apps.shutdown());
    const run = await apps.start({ target: "flutter-linux", cwd: project });
    await waitFor(() => apps.get(run.id).state === "ready");
    const began = Date.now();
    await expect(apps.action(run.id, "reload")).rejects.toMatchObject({ status: 502 });
    expect(Date.now() - began).toBeLessThan(3_000);
  });
});

describe("host daemon: app-run and display routes with real processes", () => {
  async function daemon(extra: { vncPort?: number } = {}) {
    const root = makeTempDir("hri-daemon");
    const project = flutterProject(root, "demo");
    const out = join(root, "out");
    const env = { HOME: root, TESSERACT_HOST_SHELL_DIR: join(root, "state"), SHELL: "/bin/sh", PATH: "/usr/bin:/bin", FAKE_FLUTTER_OUT: out };
    const config = { ...loadHostConfig(env, { bind: "127.0.0.1", port: "0" }, true, "linux"), shell: ["/bin/sh"] };
    const store = new HostStateStore(config.stateDir, config.stateFile);
    await store.setPin(PIN);
    shell = startHostShell(config, {
      logger: silentLogger,
      localLink: null,
      workspace: () => null,
      toolchain: { env, platform: "linux" },
      display: {
        env,
        platform: "linux",
        which: (bin) => (bin === "Xvnc" || bin === "vncpasswd" ? `/usr/bin/${bin}` : null),
        spawn: () => fakeProc(2 ** 22 + 13),
        runFilter: async () => new Uint8Array([1]),
        displayTaken: (n) => n === 77,
        freePort: async () => extra.vncPort ?? 5999,
        probe: async () => true,
        runtimeDir: () => makeTempDir("hri-display"),
      },
      appRuns: { env, projects: () => [{ id: "demo", path: project }], which: (bin) => (bin === "flutter" ? FAKE_FLUTTER : null), stopGraceMs: 1_500 },
    });
    const base = shell.url.href.replace(/\/$/, "");
    const token = store.ensureToken();
    const unlocked = await fetch(`${base}/v1/host/unlock`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pin: PIN }),
    });
    const session = HostSessionSchema.parse(await unlocked.json()).session;
    const call = async (method: string, path: string, body?: unknown, auth: string | null = session) => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { ...(auth ? { Authorization: `Bearer ${auth}` } : {}), "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await response.text();
      return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
    };
    return { base, call, project, out, root };
  }

  test("rejects every host app-run and display route without a session", async () => {
    const { call } = await daemon();
    for (const [method, path] of [
      ["GET", "/v1/host/app-runs"],
      ["POST", "/v1/host/app-runs"],
      ["GET", "/v1/host/app-runs/app_0000000000"],
      ["DELETE", "/v1/host/app-runs/app_0000000000"],
      ["GET", "/v1/host/display"],
    ] as const) {
      expect((await call(method, path, method === "POST" ? { target: "flutter-linux" } : undefined, null)).status).toBe(401);
      expect((await call(method, path, method === "POST" ? { target: "flutter-linux" } : undefined, "wrong-session")).status).toBe(401);
    }
  });

  test("POST starts a run with defines, GET shows it ready, DELETE stops it and its process group", async () => {
    const { call, project, out } = await daemon();
    const created = await call("POST", "/v1/host/app-runs", {
      target: "flutter-linux",
      cwd: project,
      dartDefines: { API_BASE_URL: "http://localhost:8000/api/v1" },
      args: ["--debug"],
    });
    expect(created.status).toBe(201);
    const run = HostAppRunSchema.parse(created.body);
    const ready = await waitFor(async () => {
      const shown = HostAppRunSchema.parse((await call("GET", `/v1/host/app-runs/${run.id}`)).body);
      return shown.state === "ready" ? shown : null;
    });
    expect(ready.viewer).toEqual({ kind: "display" });
    expect(readLines(join(out, "argv"))).toEqual(["run", "--machine", "-d", "linux", "--dart-define=API_BASE_URL=http://localhost:8000/api/v1", "--debug"]);
    expect(readFileSync(join(out, "env"), "utf8")).toContain("DISPLAY=:78\n");
    const status = await call("GET", "/v1/host/display");
    expect(status.body).toMatchObject({ available: true, vnc: { available: true }, reason: null, webPath: "/ui/vnc" });
    expect(((await call("GET", "/v1/host/app-runs")).body as unknown[]).length).toBe(1);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: project })).status).toBe(409);
    const pid = readPid(join(out, "pid"));
    const child = readPid(join(out, "child"));
    const stopped = await call("DELETE", `/v1/host/app-runs/${run.id}`);
    expect(stopped.status).toBe(200);
    expect(HostAppRunSchema.parse(stopped.body).state).toBe("stopped");
    await waitFor(() => processGone(pid) && processGone(child));
  });

  test("GET logs and POST actions work over HTTP and need a session", async () => {
    const { call, project } = await daemon();
    const run = HostAppRunSchema.parse((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: project, dartDefines: { API_TOKEN: SECRET } })).body);
    await waitFor(async () => HostAppRunSchema.parse((await call("GET", `/v1/host/app-runs/${run.id}`)).body).state === "ready");
    const logs = await call("GET", `/v1/host/app-runs/${run.id}/logs`);
    expect(logs.status).toBe(200);
    const parsed = HostAppRunLogsSchema.parse(logs.body);
    expect(JSON.stringify(parsed)).not.toContain(SECRET);
    expect(parsed.lines.length).toBeGreaterThan(0);
    expect(HostAppRunLogsSchema.parse((await call("GET", `/v1/host/app-runs/${run.id}/logs?after=${parsed.next}`)).body).lines).toEqual([]);
    expect((await call("GET", `/v1/host/app-runs/${run.id}/logs?after=abc`)).status).toBe(400);
    expect((await call("GET", `/v1/host/app-runs/${run.id}/logs?after=-1`)).status).toBe(400);
    expect((await call("GET", `/v1/host/app-runs/${run.id}/logs`, undefined, null)).status).toBe(401);
    expect((await call("GET", "/v1/host/app-runs/app_0000000000/logs")).status).toBe(404);
    const reloaded = await call("POST", `/v1/host/app-runs/${run.id}/actions`, { action: "reload" });
    expect(reloaded.status).toBe(200);
    expect(HostAppRunSchema.parse(reloaded.body).state).toBe("ready");
    expect((await call("POST", `/v1/host/app-runs/${run.id}/actions`, { action: "focus" })).status).toBe(400);
    expect((await call("POST", `/v1/host/app-runs/${run.id}/actions`, {})).status).toBe(400);
    expect((await call("POST", `/v1/host/app-runs/${run.id}/actions`, { action: "reload" }, null)).status).toBe(401);
    expect((await call("POST", "/v1/host/app-runs/app_0000000000/actions", { action: "reload" })).status).toBe(404);
    await call("DELETE", `/v1/host/app-runs/${run.id}`);
    expect((await call("POST", `/v1/host/app-runs/${run.id}/actions`, { action: "reload" })).status).toBe(409);
  });

  test("POST validates folders and bodies over HTTP", async () => {
    const { call, root } = await daemon();
    const outside = flutterProject(root, "outside");
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: outside })).status).toBe(400);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", projectId: "demo", dir: "../outside" })).status).toBe(400);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: join(root, "missing") })).status).toBe(404);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-web", cwd: join(root, "demo") })).status).toBe(400);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: join(root, "demo"), dartDefines: { "bad name": "x" } })).status).toBe(400);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: join(root, "demo"), args: ["a\nb"] })).status).toBe(400);
    expect(((await call("GET", "/v1/host/app-runs")).body as unknown[]).length).toBe(0);
  });

  test("stopping the daemon stops the runs it started", async () => {
    const { call, project, out } = await daemon();
    const created = await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: project });
    expect(created.status).toBe(201);
    await waitFor(() => existsSync(join(out, "child")));
    const pid = readPid(join(out, "pid"));
    const child = readPid(join(out, "child"));
    await shell?.stop();
    shell = null;
    await waitFor(() => processGone(pid) && processGone(child));
  });
});

describe("host display VNC bridge", () => {
  function echoServer() {
    const server = Bun.listen<undefined>({
      hostname: "127.0.0.1",
      port: 0,
      socket: {
        open(socket) {
          socket.write(new TextEncoder().encode("RFB 003.008\n"));
        },
        data(socket, data) {
          socket.write(data);
        },
      },
    });
    cleanups.push(() => server.stop(true));
    return server;
  }

  async function bridgeDaemon(vncPort: number) {
    const root = makeTempDir("hri-bridge");
    const env = { HOME: root, TESSERACT_HOST_SHELL_DIR: join(root, "state"), SHELL: "/bin/sh", PATH: "/usr/bin:/bin" };
    const config = { ...loadHostConfig(env, { bind: "127.0.0.1", port: "0" }, true, "linux"), shell: ["/bin/sh"] };
    const store = new HostStateStore(config.stateDir, config.stateFile);
    await store.setPin(PIN);
    shell = startHostShell(config, {
      logger: silentLogger,
      localLink: null,
      workspace: () => null,
      toolchain: { env, platform: "linux" },
      display: {
        env,
        platform: "linux",
        which: (bin) => (bin === "Xvnc" || bin === "vncpasswd" ? `/usr/bin/${bin}` : null),
        spawn: () => fakeProc(2 ** 22 + 17),
        runFilter: async () => new Uint8Array([1]),
        displayTaken: (n) => n === 77,
        freePort: async () => vncPort,
        probe: async () => true,
        runtimeDir: () => makeTempDir("hri-display"),
      },
      appRuns: { projects: () => [], which: () => null },
    });
    const base = shell.url.href.replace(/\/$/, "");
    const unlocked = await fetch(`${base}/v1/host/unlock`, {
      method: "POST",
      headers: { Authorization: `Bearer ${store.ensureToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pin: PIN }),
    });
    const session = HostSessionSchema.parse(await unlocked.json()).session;
    const ticket = async () =>
      TicketSchema.parse(await (await fetch(`${base}/v1/auth/ticket`, { method: "POST", headers: { Authorization: `Bearer ${session}` } })).json()).ticket;
    return { base, ticket };
  }

  function open(url: string): Promise<{ ws: WebSocket; messages: Uint8Array[] }> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, ["binary"]);
      ws.binaryType = "arraybuffer";
      const messages: Uint8Array[] = [];
      ws.onmessage = (event) => messages.push(new Uint8Array(event.data as ArrayBuffer));
      ws.onopen = () => resolve({ ws, messages });
      ws.onerror = () => reject(new Error("websocket error"));
      cleanups.push(() => ws.close());
    });
  }

  test("a ticketed WebSocket pipes bytes both ways to the VNC port, and a ticket works once", async () => {
    const echo = echoServer();
    const { base, ticket } = await bridgeDaemon(echo.port);
    const wsBase = base.replace("http", "ws");
    const first = await ticket();
    const { ws, messages } = await open(`${wsBase}/v1/host/display/vnc?ticket=${first}`);
    expect(ws.protocol).toBe("binary");
    await waitFor(() => new TextDecoder().decode(messages[0] ?? new Uint8Array()).startsWith("RFB 003.008"));
    ws.send(new Uint8Array([1, 2, 3, 4, 250]));
    await waitFor(() => messages.some((m) => m.length === 5 && m[4] === 250));
    // the stock noVNC page's alias path works as well
    const second = await ticket();
    const alias = await open(`${wsBase}/v1/display/vnc?ticket=${second}`);
    await waitFor(() => alias.messages.length > 0);
    // a used ticket is refused
    const reused = await fetch(`${base}/v1/host/display/vnc?ticket=${first}`, { headers: { Upgrade: "websocket", Connection: "Upgrade" } });
    expect(reused.status).toBe(401);
  });

  test("refuses the upgrade without a ticket, with a bogus ticket, and without a WebSocket upgrade", async () => {
    const echo = echoServer();
    const { base, ticket } = await bridgeDaemon(echo.port);
    const headers = { Upgrade: "websocket", Connection: "Upgrade" };
    expect((await fetch(`${base}/v1/host/display/vnc`, { headers })).status).toBe(401);
    expect((await fetch(`${base}/v1/host/display/vnc?ticket=nope`, { headers })).status).toBe(401);
    expect((await fetch(`${base}/v1/host/display/vnc?ticket=${await ticket()}`)).status).toBe(400);
  });

  test("closing the VNC server side closes the WebSocket", async () => {
    const echo = echoServer();
    const { base, ticket } = await bridgeDaemon(echo.port);
    const { ws } = await open(`${base.replace("http", "ws")}/v1/host/display/vnc?ticket=${await ticket()}`);
    const closed = new Promise<void>((resolve) => {
      ws.onclose = () => resolve();
    });
    echo.stop(true);
    await Promise.race([closed, Bun.sleep(5_000).then(() => Promise.reject(new Error("websocket stayed open")))]);
  });
});

// Needs a real Xvnc (TigerVNC) on this machine; skipped elsewhere. Starts only the display module, on a spare display number.
const HAVE_XVNC = Boolean(Bun.which("Xvnc", { PATH: "/usr/bin:/usr/local/bin:/bin" }));
const HAVE_XVFB = Boolean(Bun.which("Xvfb")) && Boolean(Bun.which("x11vnc"));
describe.skipIf(!(HAVE_XVNC || HAVE_XVFB))("real virtual X display", () => {
  test("starts, answers an X connection and an RFB banner on loopback, and tears down cleanly", async () => {
    const display = new HostDisplay(silentLogger, { readyTimeoutMs: 15_000 });
    cleanups.push(() => display.shutdown());
    const started = await display.ensure();
    expect(started.display).toMatch(/^:\d+$/);
    const status = await display.status();
    expect(status).toMatchObject({ available: true, vnc: { available: true } });
    const info = Bun.spawnSync(["xdpyinfo", "-display", started.display], { stdout: "pipe", stderr: "pipe" });
    if (Bun.which("xdpyinfo")) expect(info.exitCode).toBe(0);
    const banner = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("no RFB banner")), 5_000);
      Bun.connect({
        hostname: "127.0.0.1",
        port: started.port,
        socket: {
          data(socket, data) {
            clearTimeout(timer);
            socket.end();
            resolve(new TextDecoder().decode(data));
          },
          connectError: reject,
        },
      }).catch(reject);
    });
    expect(banner.startsWith("RFB ")).toBe(true);
    const number = Number(started.display.slice(1));
    await display.shutdown();
    expect(display.running()).toBe(false);
    await waitFor(() => !existsSync(`/tmp/.X11-unix/X${number}`) && !existsSync(`/tmp/.X${number}-lock`), 5_000);
  });
});
