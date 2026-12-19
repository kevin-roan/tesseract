import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HostAppRunLogsSchema, HostAppRunSchema, HostSessionSchema, TicketSchema } from "@tesseract/protocol";
import { silentLogger } from "../src/core/logger";
import { maskFlutterArgv, secretDefineValues } from "../src/services/flutter-argv";
import { HostAppRuns, machineEvent, type FlutterProcess } from "../src/host/app-runs";
import { loadHostConfig } from "../src/host/config";
import { HostDisplay, type HostProcess } from "../src/host/display";
import { startHostShell, type HostShell } from "../src/host/server";
import { HostStateStore } from "../src/host/state";
import { makeTempDir, removeTempDirs } from "./helpers";

const PIN = "482913";
let shell: HostShell | null = null;

afterEach(async () => {
  await shell?.stop();
  shell = null;
});
afterAll(() => removeTempDirs());

function fakeProc(pid: number): HostProcess {
  return { pid, exited: new Promise(() => {}), kill: () => {} };
}

function display(tools: string[], extra: Partial<ConstructorParameters<typeof HostDisplay>[1]> = {}) {
  const spawned: string[][] = [];
  const dir = makeTempDir("display-run");
  const d = new HostDisplay(silentLogger, {
    env: { PATH: "/usr/bin" },
    platform: "linux",
    which: (bin) => (tools.includes(bin) ? `/usr/bin/${bin}` : null),
    spawn: (argv) => {
      spawned.push(argv);
      return fakeProc(900000 + spawned.length);
    },
    runFilter: async () => new Uint8Array([1, 2, 3]),
    displayTaken: (n) => n === 77,
    freePort: async (from) => from + 1,
    probe: async () => true,
    runtimeDir: () => dir,
    ...extra,
  });
  return { d, spawned };
}

describe("HostDisplay", () => {
  test("is unavailable off Linux and without a VNC server, with a reason", async () => {
    expect((await display(["Xvnc"], { platform: "darwin" }).d.status()).reason).toContain("Linux");
    const none = await display([]).d.status();
    expect(none).toMatchObject({ available: false, vnc: { available: false } });
    expect(none.reason).toContain("Xvnc");
    await expect(display([]).d.ensure()).rejects.toThrow("Install TigerVNC");
  });

  test("starts Xvnc on a free display, loopback only with a password, then openbox", async () => {
    const { d, spawned } = display(["Xvnc", "vncpasswd", "openbox"]);
    const started = await d.ensure();
    expect(started).toMatchObject({ display: ":78", port: 5978 });
    const xvnc = spawned[0]!;
    expect(xvnc.slice(0, 2)).toEqual(["/usr/bin/Xvnc", ":78"]);
    expect(xvnc).toContain("-localhost");
    expect(xvnc).toContain("VncAuth");
    expect(xvnc).toContain("-nolisten");
    expect(spawned[1]).toEqual(["/usr/bin/openbox"]);
    const status = await d.status();
    expect(status).toMatchObject({ available: true, vnc: { available: true }, reason: null, webPath: "/ui/vnc" });
    expect(status.password).toHaveLength(8);
    expect(d.guiEnv({ WAYLAND_DISPLAY: "w0" })).toMatchObject({ DISPLAY: ":78", GDK_BACKEND: "x11" });
    expect(d.guiEnv({ WAYLAND_DISPLAY: "w0" }).WAYLAND_DISPLAY).toBeUndefined();
    await d.shutdown();
    expect(d.running()).toBe(false);
  });

  test("falls back to Xvfb with x11vnc", async () => {
    const { d, spawned } = display(["Xvfb", "x11vnc"], { readyTimeoutMs: 300 });
    // the X socket never appears in a fake run, so only the unavailable path is checked here
    await expect(d.ensure()).rejects.toThrow();
    expect(spawned[0]?.[0]).toBe("/usr/bin/Xvfb");
    expect(d.running()).toBe(false);
  });
});

function stream(lines: string[], closeAfter: Promise<unknown>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(`${line}\n`));
      await closeAfter;
      controller.close();
    },
  });
}

function flutterProject(root: string, name: string): string {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "pubspec.yaml"), "name: demo\ndependencies:\n  flutter:\n    sdk: flutter\n");
  return dir;
}

describe("machineEvent", () => {
  test("reads the event of a machine-protocol line", () => {
    expect(machineEvent('[{"event":"app.started","params":{}}]')).toBe("app.started");
    expect(machineEvent("Launching lib/main.dart")).toBeNull();
    expect(machineEvent("[{bad")).toBeNull();
  });
});

describe("HostAppRuns", () => {
  function runs(root: string, behavior: { stdout?: string[]; stderr?: string[]; code?: number; hold?: boolean }) {
    const spawned: { argv: string[]; cwd: string; env: Record<string, string | undefined> }[] = [];
    const written: string[] = [];
    let push: (line: string) => void = () => {};
    let answer: ((request: { id: number }) => string | null) | null = null;
    let release: (code: number) => void = () => {};
    const exitedPromise = new Promise<number>((resolve) => {
      release = resolve;
    });
    const { d } = display(["Xvnc", "vncpasswd"]);
    const apps = new HostAppRuns(d, silentLogger, {
      env: { PATH: "/usr/bin", HOME: "/home/x", TESSERACT_HOST_SHELL_TOKEN: "secret" },
      platform: "linux",
      projects: () => [{ id: "demo", path: join(root, "demo") }],
      which: (bin) => (bin === "flutter" ? "/opt/flutter/bin/flutter" : null),
      stopGraceMs: 10,
      spawn: (argv, options) => {
        spawned.push({ argv, ...options });
        if (!behavior.hold) setTimeout(() => release(behavior.code ?? 0), 20);
        const proc: FlutterProcess = {
          pid: 2 ** 22 + 7,
          stdout: new ReadableStream<Uint8Array>({
            async start(controller) {
              const encoder = new TextEncoder();
              push = (line) => controller.enqueue(encoder.encode(`${line}\n`));
              for (const line of behavior.stdout ?? []) push(line);
              await exitedPromise;
              controller.close();
            },
          }),
          stderr: stream(behavior.stderr ?? [], exitedPromise),
          exited: exitedPromise,
          write: (text) => {
            written.push(text);
            const reply = answer?.((JSON.parse(text) as { id: number }[])[0]!);
            if (reply) queueMicrotask(() => push(reply));
            return true;
          },
        };
        return proc;
      },
    });
    return { apps, spawned, d, written, answerWith: (handler: (request: { id: number }) => string | null) => (answer = handler) };
  }

  test("starts flutter-linux with dart defines on the host display and becomes ready", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const { apps, spawned } = runs(root, { stdout: ['[{"event":"app.started","params":{"appId":"a"}}]'], hold: true });
    const run = await apps.start({ target: "flutter-linux", cwd: dir, dartDefines: { API_BASE_URL: "http://localhost:8000/api/v1" } });
    expect(HostAppRunSchema.safeParse(run).success).toBe(true);
    expect(run).toMatchObject({ projectId: "demo", target: "flutter-linux", dir: null, state: "starting" });
    expect(spawned[0]!.argv).toEqual(["/opt/flutter/bin/flutter", "run", "--machine", "-d", "linux", "--dart-define=API_BASE_URL=http://localhost:8000/api/v1"]);
    expect(spawned[0]!.cwd).toBe(dir);
    expect(spawned[0]!.env.DISPLAY).toBe(":78");
    expect(spawned[0]!.env.TESSERACT_HOST_SHELL_TOKEN).toBeUndefined();
    await Bun.sleep(30);
    expect(apps.get(run.id)).toMatchObject({ state: "ready", viewer: { kind: "display" } });
    await expect(apps.start({ target: "flutter-linux", cwd: dir })).rejects.toThrow("already running");
  });

  test("keeps numbered logs with secrets masked and serves them after a sequence", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const { apps } = runs(root, {
      stdout: ["Launching lib/main.dart", '[{"event":"app.log","params":{"appId":"a","log":"token hunter2-secret used"}}]', '[{"event":"app.started","params":{"appId":"a"}}]'],
      stderr: ["warning: slow"],
      hold: true,
    });
    const run = await apps.start({ target: "flutter-linux", cwd: dir, dartDefines: { API_TOKEN: "hunter2-secret" } });
    await Bun.sleep(40);
    const all = apps.logs(run.id);
    expect(HostAppRunLogsSchema.safeParse(all).success).toBe(true);
    const texts = all.lines.map((line) => line.text);
    expect(texts).toContain("Launching lib/main.dart");
    expect(texts).toContain("token *** used");
    expect(texts.join("\n")).not.toContain("hunter2-secret");
    expect(all.lines.find((line) => line.text === "warning: slow")?.stream).toBe("stderr");
    expect(all.lines.map((line) => line.seq)).toEqual(all.lines.map((_, index) => index + 1));
    expect(all.next).toBe(all.lines.length);
    expect(apps.logs(run.id, 2).lines.map((line) => line.seq)).toEqual(all.lines.slice(2).map((line) => line.seq));
    expect(apps.logs(run.id, all.next)).toEqual({ lines: [], next: all.next });
  });

  test("keeps only the last 1000 lines", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const { apps } = runs(root, { stdout: Array.from({ length: 1200 }, (_, index) => `line ${index + 1}`), hold: true });
    const run = await apps.start({ target: "flutter-linux", cwd: dir });
    await Bun.sleep(60);
    const all = apps.logs(run.id);
    expect(all.lines).toHaveLength(1000);
    expect(all.next).toBe(1200);
    expect(all.lines[0]).toMatchObject({ seq: 201, text: "line 201" });
  });

  test("reload and restart go through app.restart once ready", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const { apps, written, answerWith } = runs(root, { stdout: ['[{"event":"app.started","params":{"appId":"app-1"}}]'], hold: true });
    const run = await apps.start({ target: "flutter-linux", cwd: dir });
    await Bun.sleep(30);
    expect(apps.get(run.id).actions).toEqual(["reload", "restart"]);
    answerWith((request) => JSON.stringify([{ id: request.id, result: { code: 0 } }]));
    await apps.action(run.id, "restart");
    await apps.action(run.id, "reload");
    const sent = written.map((text) => (JSON.parse(text) as { method: string; params: { appId: string; fullRestart: boolean } }[])[0]!);
    expect(sent[0]).toMatchObject({ method: "app.restart", params: { appId: "app-1", fullRestart: true } });
    expect(sent[1]).toMatchObject({ method: "app.restart", params: { appId: "app-1", fullRestart: false } });
    answerWith((request) => JSON.stringify([{ id: request.id, result: { code: 1, message: "compile error" } }]));
    await expect(apps.action(run.id, "reload")).rejects.toThrow("compile error");
  });

  test("actions need a ready run", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const { apps } = runs(root, { hold: true });
    const run = await apps.start({ target: "flutter-linux", cwd: dir });
    await expect(apps.action(run.id, "reload")).rejects.toThrow("not running");
  });

  test("reports a failed run with the tail of stderr", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const { apps } = runs(root, { stderr: ["Error: no linux toolchain"], code: 1 });
    const run = await apps.start({ target: "flutter-linux", cwd: dir });
    await Bun.sleep(80);
    expect(apps.get(run.id)).toMatchObject({ state: "failed", error: "flutter exited with code 1: Error: no linux toolchain", viewer: null });
  });

  test("refuses folders outside the linked projects, symlink escapes, other targets and non-Flutter folders", async () => {
    const root = makeTempDir("host-runs");
    flutterProject(root, "demo");
    const outside = flutterProject(root, "other");
    symlinkSync(outside, join(root, "demo", "escape"));
    const { apps } = runs(root, {});
    await expect(apps.start({ target: "flutter-linux", cwd: outside })).rejects.toThrow("not inside a project");
    await expect(apps.start({ target: "flutter-linux", cwd: join(root, "demo", "escape") })).rejects.toThrow("not inside a project");
    await expect(apps.start({ target: "flutter-linux", projectId: "demo", dir: "../other" })).rejects.toThrow("inside the project");
    await expect(apps.start({ target: "flutter-linux", cwd: join(root, "nope") })).rejects.toThrow("does not exist");
    await expect(apps.start({ target: "flutter-web", cwd: join(root, "demo") })).rejects.toThrow("flutter-linux only");
    mkdirSync(join(root, "demo", "plain"));
    await expect(apps.start({ target: "flutter-linux", cwd: join(root, "demo", "plain") })).rejects.toThrow("not a Flutter project");
    await expect(apps.start({ target: "flutter-linux" })).rejects.toThrow("cwd or a projectId");
  });
});

/** A held Flutter process the test drives: push stdout/stderr lines, read what was written to stdin, end it. */
function liveFlutter(root: string, options: { onWrite?: (text: string, push: (line: string) => void) => boolean } = {}) {
  const encoder = new TextEncoder();
  let out!: ReadableStreamDefaultController<Uint8Array>;
  let err!: ReadableStreamDefaultController<Uint8Array>;
  const stdout = new ReadableStream<Uint8Array>({ start: (c) => void (out = c) });
  const stderr = new ReadableStream<Uint8Array>({ start: (c) => void (err = c) });
  let end: (code: number) => void = () => {};
  const exited = new Promise<number>((resolve) => void (end = resolve));
  const writes: string[] = [];
  const spawned: string[][] = [];
  const push = (line: string) => out.enqueue(encoder.encode(`${line}\n`));
  const pushErr = (line: string) => err.enqueue(encoder.encode(`${line}\n`));
  const finish = (code: number) => {
    out.close();
    err.close();
    end(code);
  };
  const { d } = display(["Xvnc", "vncpasswd"]);
  const apps = new HostAppRuns(d, silentLogger, {
    env: { PATH: "/usr/bin", HOME: "/home/x" },
    platform: "linux",
    projects: () => [{ id: "demo", path: join(root, "demo") }],
    which: (bin) => (bin === "flutter" ? "/opt/flutter/bin/flutter" : null),
    stopGraceMs: 10,
    requestTimeoutMs: 80,
    spawn: (argv) => {
      spawned.push(argv);
      return {
        pid: 2 ** 22 + 9,
        stdout,
        stderr,
        exited,
        write: (text) => {
          writes.push(text);
          return options.onWrite ? options.onWrite(text, push) : true;
        },
      };
    },
  });
  return { apps, push, pushErr, finish, writes, spawned };
}

const STARTED = '[{"event":"app.started","params":{"appId":"app-1"}}]';

describe("HostAppRuns logs", () => {
  test("keeps output with increasing seq, scrubs secret define values and polls with after", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const f = liveFlutter(root);
    const run = await f.apps.start({ target: "flutter-linux", cwd: dir, dartDefines: { API_TOKEN: "hunter2hunter2", API_BASE_URL: "http://x/api" } });
    f.push("Launching lib/main.dart");
    f.push('[{"event":"app.log","params":{"appId":"app-1","log":"token is hunter2hunter2 ok"}}]');
    await Bun.sleep(10);
    f.pushErr("warning: http://x/api");
    await Bun.sleep(20);
    const first = f.apps.logs(run.id);
    expect(first.lines.map((line) => [line.seq, line.stream, line.text])).toEqual([
      [1, "stdout", "Launching lib/main.dart"],
      [2, "system", "token is *** ok"],
      [3, "stderr", "warning: http://x/api"],
    ]);
    expect(first.next).toBe(3);
    expect(JSON.stringify(first)).not.toContain("hunter2");
    f.push("later");
    await Bun.sleep(20);
    const second = f.apps.logs(run.id, first.next);
    expect(second.lines).toEqual([{ seq: 4, stream: "stdout", text: "later" }]);
    expect(f.apps.logs(run.id, 4)).toEqual({ lines: [], next: 4 });
    f.finish(0);
    await f.apps.stop(run.id);
  });

  test("keeps at most 1000 lines and an unknown run is 404", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const f = liveFlutter(root);
    const run = await f.apps.start({ target: "flutter-linux", cwd: dir });
    for (let index = 1; index <= 1100; index += 1) f.push(`line ${index}`);
    await Bun.sleep(60);
    const logs = f.apps.logs(run.id);
    expect(logs.lines).toHaveLength(1000);
    expect(logs.lines[0]!.text).toBe("line 101");
    expect(logs.next).toBe(1100);
    expect(() => f.apps.logs("app_0000000000")).toThrow("not found");
    f.finish(0);
    await f.apps.stop(run.id);
  });
});

describe("HostAppRuns actions", () => {
  test("lists reload and restart once ready and sends app.restart with the app id", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const f = liveFlutter(root, {
      onWrite: (text, push) => {
        const [request] = JSON.parse(text) as { id: number }[];
        push(`[{"id":${request!.id},"result":{"code":0,"message":"ok"}}]`);
        return true;
      },
    });
    const run = await f.apps.start({ target: "flutter-linux", cwd: dir });
    expect(run.actions).toEqual([]);
    await expect(f.apps.action(run.id, "reload")).rejects.toThrow("not running");
    f.push(STARTED);
    await Bun.sleep(20);
    expect(f.apps.get(run.id).actions).toEqual(["reload", "restart"]);
    await f.apps.action(run.id, "reload");
    await f.apps.action(run.id, "restart");
    const sent = f.writes.map((text) => (JSON.parse(text) as { id: number; method: string; params: Record<string, unknown> }[])[0]!);
    expect(sent.map((request) => [request.id, request.method, request.params])).toEqual([
      [1, "app.restart", { appId: "app-1", fullRestart: false, pause: false }],
      [2, "app.restart", { appId: "app-1", fullRestart: true, pause: false }],
    ]);
    await expect(f.apps.action(run.id, "focus" as never)).rejects.toThrow("reload and restart only");
    f.finish(0);
    await f.apps.stop(run.id);
    expect(f.apps.get(run.id).actions).toEqual([]);
  });

  test("fails with Flutter's message, on a write failure, on a timeout and when the process ends", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    let mode: "error" | "writeFail" | "silent" = "error";
    const f = liveFlutter(root, {
      onWrite: (text, push) => {
        if (mode === "writeFail") return false;
        if (mode === "error") {
          const [request] = JSON.parse(text) as { id: number }[];
          push(`[{"id":${request!.id},"result":{"code":1,"message":"compile error"}}]`);
        }
        return true;
      },
    });
    const run = await f.apps.start({ target: "flutter-linux", cwd: dir });
    f.push(STARTED);
    await Bun.sleep(20);
    await expect(f.apps.action(run.id, "reload")).rejects.toThrow("Flutter reload failed: compile error");
    mode = "writeFail";
    await expect(f.apps.action(run.id, "reload")).rejects.toThrow("Could not write to the flutter process");
    mode = "silent";
    await expect(f.apps.action(run.id, "restart")).rejects.toThrow("did not answer");
    const pending = f.apps.action(run.id, "restart");
    await Bun.sleep(10);
    f.finish(0);
    await expect(pending).rejects.toThrow("process ended");
    await expect(f.apps.action(run.id, "reload")).rejects.toThrow("not running");
  });
});

describe("HostAppRuns lifecycle", () => {
  test("is unavailable without Flutter and refuses a second run of the same app", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const { d } = display(["Xvnc", "vncpasswd"]);
    const none = new HostAppRuns(d, silentLogger, { env: { PATH: "/usr/bin" }, platform: "linux", projects: () => [{ id: "demo", path: dir }], which: () => null });
    await expect(none.start({ target: "flutter-linux", cwd: dir })).rejects.toThrow("Flutter SDK is not installed");
    const f = liveFlutter(root);
    const run = await f.apps.start({ target: "flutter-linux", cwd: dir });
    await expect(f.apps.start({ target: "flutter-linux", cwd: dir })).rejects.toThrow("already running");
    f.finish(0);
    await f.apps.stop(run.id);
  });

  test("stop ends the run as stopped and it can be started again", async () => {
    const root = makeTempDir("host-runs");
    const dir = flutterProject(root, "demo");
    const f = liveFlutter(root);
    const run = await f.apps.start({ target: "flutter-linux", cwd: dir });
    f.push(STARTED);
    await Bun.sleep(20);
    // The fake pid is not a real process group, so end the process the way a SIGTERM would.
    setTimeout(() => f.finish(143), 5);
    const stopped = await f.apps.stop(run.id);
    expect(stopped).toMatchObject({ state: "stopped", viewer: null, actions: [] });
    expect(stopped.endedAt).not.toBeNull();
  });
});

describe("secret masking in argv", () => {
  test("masks secret-looking defines and keeps the others", () => {
    expect(maskFlutterArgv(["flutter", "--dart-define=API_KEY=abc123", "--dart-define=API_BASE_URL=http://x"])).toEqual([
      "flutter",
      "--dart-define=API_KEY=***",
      "--dart-define=API_BASE_URL=http://x",
    ]);
    expect(secretDefineValues({ DB_PASSWORD: "longsecret", MODE: "debug", SHORT_TOKEN: "ab" })).toEqual(["longsecret"]);
  });
});

describe("host daemon routes", () => {
  async function start() {
    const home = makeTempDir("host-display-daemon");
    const env = { HOME: home, TESSERACT_HOST_SHELL_DIR: join(home, "state"), SHELL: "/bin/sh", PATH: "/usr/bin:/bin" };
    const config = { ...loadHostConfig(env, { bind: "127.0.0.1", port: "0" }, true, "linux"), shell: ["/bin/sh"] };
    const store = new HostStateStore(config.stateDir, config.stateFile);
    await store.setPin(PIN);
    shell = startHostShell(config, {
      logger: silentLogger,
      localLink: null,
      workspace: () => null,
      toolchain: { env, platform: "linux" },
      display: { env, platform: "linux", which: () => null },
      appRuns: { projects: () => [], which: () => null },
    });
    const base = shell.url.href.replace(/\/$/, "");
    const token = store.ensureToken();
    const unlocked = await fetch(`${base}/v1/host/unlock`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pin: PIN }),
    });
    const session = HostSessionSchema.parse(await unlocked.json()).session;
    const call = async (method: string, path: string, body?: unknown, auth = session) => {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { Authorization: `Bearer ${auth}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, body: (await response.json()) as Record<string, unknown> };
    };
    return { base, call, home };
  }

  test("GET /v1/host/display says why it is unavailable and needs a session", async () => {
    const { call } = await start();
    const status = await call("GET", "/v1/host/display");
    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({ available: false, vnc: { available: false } });
    expect(String(status.body.reason)).toContain("Xvnc");
    expect((await call("GET", "/v1/host/display", undefined, "wrong")).status).toBe(401);
  });

  test("app-run routes validate the body and 404 unknown runs", async () => {
    const { call } = await start();
    expect((await call("GET", "/v1/host/app-runs")).body).toEqual([] as never);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux" })).status).toBe(400);
    expect((await call("POST", "/v1/host/app-runs", { target: "flutter-linux", cwd: "relative" })).status).toBe(400);
    expect((await call("GET", "/v1/host/app-runs/app_0000000000")).status).toBe(404);
    expect((await call("DELETE", "/v1/host/app-runs/app_0000000000")).status).toBe(404);
    expect((await call("GET", "/v1/host/app-runs/app_0000000000/logs")).status).toBe(404);
    expect((await call("GET", "/v1/host/app-runs/app_0000000000/logs?after=-1")).status).toBe(400);
    expect((await call("POST", "/v1/host/app-runs/app_0000000000/actions", { action: "reload" })).status).toBe(404);
    expect((await call("POST", "/v1/host/app-runs/app_0000000000/actions", { action: "focus" })).status).toBe(400);
  });

  test("the VNC socket needs a ticket and the display", async () => {
    const { base, call } = await start();
    const denied = await fetch(`${base}/v1/host/display/vnc`, { headers: { Upgrade: "websocket", Connection: "Upgrade" } });
    expect(denied.status).toBe(401);
    const ticket = TicketSchema.parse((await call("POST", "/v1/auth/ticket")).body).ticket;
    const unavailable = await fetch(`${base}/v1/host/display/vnc?ticket=${ticket}`, { headers: { Upgrade: "websocket", Connection: "Upgrade" } });
    expect(unavailable.status).toBe(503);
  });
});
