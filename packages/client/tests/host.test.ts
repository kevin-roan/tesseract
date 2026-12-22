import { describe, expect, test } from "bun:test";
import { DEFAULT_IOS_STREAM, PROTOCOL_VERSION } from "@tesseract/protocol";
import { sampleAndroidLink, sampleEmulator, sampleHostAndroidStatus, sampleHostIosStatus, sampleIosInstall, sampleSandboxIosStatus, sampleSimDevice, sampleTerminal, sampleTicket } from "@tesseract/protocol/fixtures";
import { HostShellClient, ProtocolVersionError, type FetchLike, type HttpRequestInit, type HttpResponse } from "../src/index";

const BASE = "http://100.101.102.103:7701";
const TOKEN = "host-token";

type Call = { url: string; init: HttpRequestInit };

function respond(status: number, body: unknown): HttpResponse {
  const text = body === undefined ? "" : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: `status ${status}`,
    headers: { get: () => null },
    text: async () => text,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer,
  };
}

function hostClient(handler: (call: Call) => HttpResponse) {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    const call = { url, init };
    calls.push(call);
    return handler(call);
  };
  return { client: new HostShellClient({ baseUrl: BASE, token: TOKEN, fetch }), calls };
}

const health = { ok: true as const, service: "host-shell" as const, version: "0.1.0", protocolVersion: PROTOCOL_VERSION, hostId: "workstation" };

describe("HostShellClient", () => {
  test("hostHealth is unauthenticated and checks the protocol version", async () => {
    const { client, calls } = hostClient(() => respond(200, health));
    expect(await client.hostHealth()).toEqual(health);
    expect(calls[0]?.url).toBe(`${BASE}/v1/health`);
    expect(calls[0]?.init.headers.Authorization).toBeUndefined();

    const old = hostClient(() => respond(200, { ...health, protocolVersion: 99 }));
    await expect(old.client.hostHealth()).rejects.toBeInstanceOf(ProtocolVersionError);
  });

  test("sends the host token as the bearer for terminals and tickets", async () => {
    const { client, calls } = hostClient((call) => {
      const path = new URL(call.url).pathname;
      if (path === "/v1/auth/ticket") return respond(200, sampleTicket);
      if (path === "/v1/terminals") return respond(call.init.method === "POST" ? 201 : 200, call.init.method === "POST" ? sampleTerminal : [sampleTerminal]);
      return respond(404, {});
    });
    expect(client.baseUrl).toBe(BASE);
    await client.listTerminals();
    await client.createTerminal({ kind: "shell", cols: 80, rows: 24 });
    const page = await client.terminalPageUrl(sampleTerminal.id);
    expect(page).toBe(`${BASE}/ui/terminal#ticket=${sampleTicket.ticket}&session=${sampleTerminal.id}`);
    expect(calls.every((call) => call.init.headers.Authorization === `Bearer ${TOKEN}`)).toBe(true);
  });

  test("drives the host Android emulator and link", async () => {
    const replies: Record<string, HttpResponse> = {
      "GET /v1/android": respond(200, sampleHostAndroidStatus),
      "POST /v1/android/emulator": respond(202, { ...sampleEmulator, state: "starting" }),
      "DELETE /v1/android/emulator": respond(200, { ...sampleEmulator, state: "stopping" }),
      "POST /v1/android/link": respond(200, sampleAndroidLink),
      "DELETE /v1/android/link": respond(200, { configured: false, sandboxUrl: null, connected: false, lastError: null, local: false }),
      "POST /v1/auth/ticket": respond(200, sampleTicket),
      "GET /v1/android/devices": respond(200, sampleHostAndroidStatus.devices),
      "GET /v1/android/stream": respond(200, sampleHostAndroidStatus.stream),
      "PUT /v1/android/stream": respond(200, { ...sampleHostAndroidStatus.stream, maxFps: 30 }),
    };
    const { client, calls } = hostClient((call) => replies[`${call.init.method} ${new URL(call.url).pathname}`] ?? respond(404, {}));
    expect(await client.hostAndroidStatus()).toEqual(sampleHostAndroidStatus);
    expect((await client.startEmulator({ avd: "Pixel_8_API_35", coldBoot: true })).state).toBe("starting");
    expect((await client.stopEmulator()).state).toBe("stopping");
    expect(await client.linkSandbox({ sandboxUrl: "http://100.64.0.2:7700", token: "t" })).toEqual(sampleAndroidLink);
    expect((await client.unlinkSandbox()).configured).toBe(false);
    expect(await client.androidScreenPageUrl(1280)).toBe(`${BASE}/ui/android#ticket=${sampleTicket.ticket}&maxSize=1280`);
    expect(await client.androidScreenPageUrl(720, "192.168.56.101:5555")).toBe(
      `${BASE}/ui/android#ticket=${sampleTicket.ticket}&maxSize=720&serial=192.168.56.101%3A5555`,
    );
    expect(await client.androidDevices()).toEqual(sampleHostAndroidStatus.devices);
    expect(await client.androidStreamSettings()).toEqual(sampleHostAndroidStatus.stream);
    expect((await client.updateAndroidStream({ maxFps: 30 })).maxFps).toBe(30);
    expect(JSON.parse(calls[1]?.init.body ?? "{}")).toEqual({ avd: "Pixel_8_API_35", coldBoot: true });
    expect(calls.every((call) => call.init.headers.Authorization === `Bearer ${TOKEN}`)).toBe(true);
  });

  test("reads the desktop sources and builds the viewer page", async () => {
    const status = { available: false, reason: "Open Tesseract on your computer", publisher: null, sources: [], activeViewers: 0 };
    const replies: Record<string, HttpResponse> = {
      "GET /v1/desktop": respond(200, status),
      "POST /v1/auth/ticket": respond(200, sampleTicket),
    };
    const { client, calls } = hostClient((call) => replies[`${call.init.method} ${new URL(call.url).pathname}`] ?? respond(404, {}));
    expect(await client.desktopStatus()).toEqual(status);
    expect(await client.desktopPageUrl({ source: "screen:1:0", view: "1" })).toBe(
      `${BASE}/ui/desktop#ticket=${sampleTicket.ticket}&source=screen%3A1%3A0&view=1`,
    );
    expect(calls.every((call) => call.init.headers.Authorization === `Bearer ${TOKEN}`)).toBe(true);
  });

  test("stopEmulator passes a force-kill signal as a query, an AbortSignal as before", async () => {
    const { client, calls } = hostClient(() => respond(200, { ...sampleEmulator, state: "stopping" }));
    await client.stopEmulator();
    await client.stopEmulator({ signal: "SIGKILL" });
    await client.stopEmulator({ signal: new AbortController().signal });
    expect(calls.map((call) => call.url)).toEqual([`${BASE}/v1/android/emulator`, `${BASE}/v1/android/emulator?signal=SIGKILL`, `${BASE}/v1/android/emulator`]);
  });

  test("drives the host iOS Simulator, link and installs", async () => {
    const replies: Record<string, HttpResponse> = {
      "GET /v1/ios": respond(200, sampleHostIosStatus),
      "POST /v1/ios/simulator": respond(202, { ...sampleSimDevice, state: "booting" }),
      "DELETE /v1/ios/simulator": respond(200, { ...sampleSimDevice, state: "shutting_down" }),
      "POST /v1/ios/link": respond(200, sampleAndroidLink),
      "DELETE /v1/ios/link": respond(200, { configured: false, sandboxUrl: null, connected: false, lastError: null, local: false }),
      "GET /v1/ios/installs": respond(200, [sampleIosInstall]),
      [`POST /v1/ios/installs/${sampleIosInstall.id}`]: respond(200, { ...sampleIosInstall, state: "approved" }),
      "GET /v1/ios/stream": respond(200, DEFAULT_IOS_STREAM),
      "PUT /v1/ios/stream": respond(200, { ...DEFAULT_IOS_STREAM, encoding: "mjpeg" }),
      "POST /v1/auth/ticket": respond(200, sampleTicket),
    };
    const { client, calls } = hostClient((call) => replies[`${call.init.method} ${new URL(call.url).pathname}`] ?? respond(404, {}));
    expect(await client.hostIosStatus()).toEqual(sampleHostIosStatus);
    expect((await client.bootSimulator({ udid: sampleSimDevice.udid })).state).toBe("booting");
    expect((await client.shutdownSimulator()).state).toBe("shutting_down");
    await client.shutdownSimulator({ signal: "SIGKILL" });
    expect(await client.linkIosSandbox({ sandboxUrl: "http://100.64.0.2:7700", token: "t" })).toEqual(sampleAndroidLink);
    expect((await client.unlinkIosSandbox()).configured).toBe(false);
    expect(await client.iosInstalls()).toEqual([sampleIosInstall]);
    expect((await client.decideIosInstall(sampleIosInstall.id, true)).state).toBe("approved");
    expect(await client.iosScreenPageUrl(1280)).toBe(`${BASE}/ui/ios#ticket=${sampleTicket.ticket}&maxSize=1280`);
    expect(await client.iosScreenSocketUrl(720, sampleSimDevice.udid)).toBe(
      `ws://100.101.102.103:7701/v1/ios/screen?maxSize=720&udid=${sampleSimDevice.udid}&ticket=${sampleTicket.ticket}`,
    );
    expect(await client.iosStreamSettings()).toEqual(DEFAULT_IOS_STREAM);
    expect((await client.updateIosStream({ encoding: "mjpeg" })).encoding).toBe("mjpeg");
    expect(JSON.parse(calls.find((call) => call.init.method === "PUT")?.init.body ?? "{}")).toEqual({ encoding: "mjpeg" });
    expect(calls.map((call) => call.url)).toContain(`${BASE}/v1/ios/simulator?signal=SIGKILL`);
    expect(JSON.parse(calls[1]?.init.body ?? "{}")).toEqual({ udid: sampleSimDevice.udid });
    expect(calls.every((call) => call.init.headers.Authorization === `Bearer ${TOKEN}`)).toBe(true);
  });

  test("getIosStatus reads the sandbox side", async () => {
    const { client } = hostClient(() => respond(200, sampleSandboxIosStatus));
    expect(await client.getIosStatus()).toEqual(sampleSandboxIosStatus);
  });

  test("installOnSimulator posts the artifact id to the controller", async () => {
    const request = sampleSandboxIosStatus.requests[0]!;
    const running = { ...request, type: "install" as const, url: null, artifactId: "art_7h3k9m2p4q", state: "running" as const, stage: null, endedAt: null };
    const { client, calls } = hostClient(() => respond(202, running));
    expect(await client.installOnSimulator("art_7h3k9m2p4q")).toEqual(running);
    expect(calls[0]?.url).toBe(`${BASE}/v1/ios/installs`);
    expect(calls[0]?.init.method).toBe("POST");
    expect(JSON.parse(calls[0]?.init.body ?? "{}")).toEqual({ artifactId: "art_7h3k9m2p4q" });
  });
});
