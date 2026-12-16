import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AppRun, EmulatorInfo, RunTargetInfo } from "@tesseract/protocol";
import { androidReversePorts, expoGoCompatible } from "../src/services/app-runs";
import { installFixture, makeTempDir, removeTempDirs, startTestController, waitFor, writeFiles, type TestController, type WsClient } from "./helpers";

// A Mac host: the emulator is never network isolated, and it starts only when a run asks for it.
const RUNNING: EmulatorInfo = {
  state: "running",
  avd: "Pixel_9_Pro_API_35",
  serial: "emulator-5554",
  managed: false,
  isolated: false,
  width: 1280,
  height: 2856,
  startedAt: "2026-11-06T10:00:00.000Z",
  error: null,
};
const STOPPED: EmulatorInfo = { ...RUNNING, state: "stopped", serial: null, width: null, height: null, startedAt: null };

let t: TestController;
let host: WsClient;
let projects: string;
let adbDir: string;
let tunnelPort: number;
const PUBSPEC = "name: hello\nenvironment:\n  sdk: ^3.5.0\ndependencies:\n  flutter:\n    sdk: flutter\n";

function freePort(): number {
  const probe = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const port = probe.port;
  probe.stop(true);
  return port;
}

async function expoAndroid(): Promise<RunTargetInfo | undefined> {
  const { body } = await t.json<RunTargetInfo[]>("GET", "/v1/projects/expo/run-targets");
  return body.find((entry) => entry.target === "expo-android");
}

async function runOf(id: string): Promise<AppRun> {
  return (await t.json<AppRun>("GET", `/v1/app-runs/${id}`)).body;
}

async function output(run: AppRun): Promise<string> {
  const id = run.processIds[0];
  if (!id) return "";
  const { body } = await t.json<unknown>("GET", `/v1/processes/${id}/logs`);
  return JSON.stringify(body);
}

beforeAll(async () => {
  const workspace = makeTempDir("android-start");
  adbDir = makeTempDir("android-start-adb");
  const flutterDir = makeTempDir("android-start-flutter");
  tunnelPort = freePort();
  projects = join(workspace, "projects");
  writeFiles(projects, {
    "expo/package.json": JSON.stringify({ name: "expo", dependencies: { expo: "1" } }),
    "expo/bun.lock": "{}",
    "flutter_app/pubspec.yaml": PUBSPEC,
    "flutter_app/android/build.gradle": "",
    "flutter_app/tesseract.json": JSON.stringify({ android: { reversePorts: [8080] } }),
  });
  mkdirSync(join(projects, "expo", "node_modules", ".bin"), { recursive: true });
  installFixture(join(projects, "expo", "node_modules", ".bin"), "fake-expo.ts", "expo");
  t = await startTestController({
    workspace,
    env: {
      TESSERACT_ADB: installFixture(adbDir, "fake-adb.sh", "adb"),
      TESSERACT_ADB_TUNNEL_PORT: String(tunnelPort),
      TESSERACT_FLUTTER: installFixture(flutterDir, "fake-flutter.sh", "flutter"),
    },
    controller: { androidLink: { pingIntervalMs: 100, reconnectIntervalMs: 300 }, appRuns: { readyPollMs: 50 } },
  });
  host = await t.socket("/v1/android/link");
  host.send({ type: "hello", hostId: "mac-mini", version: "1.0.0" });
  host.send({ type: "emulator", emulator: STOPPED });
  await waitFor(async () => (await t.json<{ hostId: string | null }>("GET", "/v1/android")).body.hostId === "mac-mini");
});

afterAll(async () => {
  await t.stop();
  removeTempDirs();
});

describe("Android runs on an unisolated host emulator that is not running yet", () => {
  test("expo-android is available while the emulator is stopped", async () => {
    expect(await expoAndroid()).toMatchObject({ available: true, reason: null });
  });

  test("a run asks the host to start the emulator, waits for it, then opens the app in Expo Go", async () => {
    const started = await t.json<AppRun>("POST", "/v1/projects/expo/app-runs", { target: "expo-android" });
    expect(started.status).toBe(201);
    expect(started.body).toMatchObject({ state: "starting", processIds: [] });

    const request = await host.waitFor<{ type: string; requestId: string }>((message) => message.type === "start");
    host.send({ type: "started", requestId: request.requestId, ok: true, error: null });
    host.send({ type: "emulator", emulator: { ...RUNNING, state: "starting" } });
    await Bun.sleep(100);
    expect((await runOf(started.body.id)).processIds).toEqual([]);
    host.send({ type: "emulator", emulator: RUNNING });

    const ready = await waitFor(async () => {
      const run = await runOf(started.body.id);
      return run.state === "ready" ? run : null;
    }, 15_000);
    const log = await output(ready);
    expect(log).toContain("ARGS: start --go --android --port");
    expect(log).toContain("HOSTNAME: 127.0.0.1 CI: 1");
    await t.json("DELETE", `/v1/app-runs/${ready.id}`);
  });

  test("a start the host refuses fails the run with its reason", async () => {
    host.send({ type: "emulator", emulator: STOPPED });
    await waitFor(async () => (await t.json<{ emulator: EmulatorInfo | null }>("GET", "/v1/android")).body.emulator?.state === "stopped");
    const before = host.messages.length;
    const started = await t.json<AppRun>("POST", "/v1/projects/expo/app-runs", { target: "expo-android" });
    const request = await waitFor(() => host.messages.slice(before).find((message) => (message as { type?: string }).type === "start") as { requestId: string } | undefined);
    host.send({ type: "started", requestId: request.requestId, ok: false, error: "The host has no Android Virtual Device" });
    const failed = await waitFor(async () => {
      const run = await runOf(started.body.id);
      return run.state === "failed" ? run : null;
    });
    expect(failed).toMatchObject({ error: "The host has no Android Virtual Device", processIds: [] });
  });

  test("Expo Go is used only when the project needs no native build", () => {
    const cwd = join(projects, "expo");
    expect(expoGoCompatible({ deps: new Set(["expo"]) }, cwd)).toBe(true);
    expect(expoGoCompatible({ deps: new Set(["expo", "expo-dev-client"]) }, cwd)).toBe(false);
    mkdirSync(join(cwd, "android"));
    expect(expoGoCompatible({ deps: new Set(["expo"]) }, cwd)).toBe(false);
  });
});

describe("backend ports of Android runs (adb reverse)", () => {
  const serial = () => `127.0.0.1:${tunnelPort}`;
  const reverseCalls = () =>
    readFileSync(join(adbDir, "adb.log"), "utf8")
      .split("\n")
      .filter((line) => line.includes(" reverse "));

  beforeAll(async () => {
    host.send({ type: "emulator", emulator: RUNNING });
    await waitFor(async () => (await t.json<{ adbConnected: boolean }>("GET", "/v1/android")).body.adbConnected);
  });

  test("forwards tesseract.json ports and requested ones before flutter installs the app", async () => {
    writeFileSync(join(adbDir, "adb.log"), "");
    const started = await t.json<AppRun>("POST", "/v1/projects/flutter_app/app-runs", { target: "flutter-android", reversePorts: [9000, 8080] });
    expect(started.status).toBe(201);
    const ready = await waitFor(async () => {
      const run = await runOf(started.body.id);
      return run.state === "ready" ? run : null;
    }, 15_000);
    expect(reverseCalls()).toEqual([`-s ${serial()} reverse tcp:8080 tcp:8080`, `-s ${serial()} reverse tcp:9000 tcp:9000`]);
    expect(await output(ready)).toContain(`ARGS: run --machine -d ${serial()}`);
    await t.json("DELETE", `/v1/app-runs/${ready.id}`);
  });

  test("a failed adb reverse refuses the run with adb's reason", async () => {
    writeFileSync(join(adbDir, "adb.reverse-fails"), "");
    try {
      const refused = await t.json<{ error: { message: string } }>("POST", "/v1/projects/flutter_app/app-runs", { target: "flutter-android" });
      expect(refused.status).toBe(503);
      expect(JSON.stringify(refused.body)).toContain("adb reverse tcp:8080 failed");
      expect(JSON.stringify(refused.body)).toContain("device offline");
    } finally {
      rmSync(join(adbDir, "adb.reverse-fails"));
    }
  });

  test("an invalid tesseract.json is a 400, not a silent no-op", async () => {
    const file = join(projects, "flutter_app", "tesseract.json");
    writeFileSync(file, JSON.stringify({ android: { reversePorts: ["8080"] } }));
    try {
      const refused = await t.json<unknown>("POST", "/v1/projects/flutter_app/app-runs", { target: "flutter-android" });
      expect(refused.status).toBe(400);
      expect(JSON.stringify(refused.body)).toContain("android.reversePorts.0");
    } finally {
      writeFileSync(file, JSON.stringify({ android: { reversePorts: [8080] } }));
    }
  });

  test("reads the package folder and the project root, without duplicates", () => {
    const root = makeTempDir("reverse-root");
    writeFiles(root, {
      "tesseract.json": JSON.stringify({ android: { reversePorts: [8080, 5432] }, other: true }),
      "apps/mobile/tesseract.json": JSON.stringify({ android: { reversePorts: [3000, 8080] } }),
    });
    expect(androidReversePorts([join(root, "apps/mobile"), root], [3000, 4000])).toEqual([3000, 8080, 5432, 4000]);
    expect(androidReversePorts([makeTempDir("reverse-none")])).toEqual([]);
    writeFiles(root, { "tesseract.json": "{" });
    expect(() => androidReversePorts([root])).toThrow("not valid JSON");
  });
});
