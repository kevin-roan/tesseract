import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  DESKTOP_LIMITS,
  DesktopDaemonMessageSchema,
  DesktopStatusSchema,
  DesktopViewServerMessageSchema,
  type DesktopDaemonMessage,
  type DesktopPublisherInfo,
  type DesktopPublisherMessage,
  type DesktopSource,
  type DesktopViewServerMessage,
} from "@tesseract/protocol";
import { silentLogger } from "../src/core/logger";
import { loadHostConfig, type HostConfig } from "../src/host/config";
import { DesktopAudit } from "../src/host/desktop/audit";
import { DESKTOP_MESSAGES, HostDesktop, type DesktopViewRequest, type HostDesktopOptions } from "../src/host/desktop/broker";
import { embeddedNodeWhois, publisherRefusal } from "../src/host/desktop/locality";
import { startHostShell, type HostShell, type HostShellOptions } from "../src/host/server";
import { HostDeviceTokenStore, HostStateStore } from "../src/host/state";
import { makeTempDir, removeTempDirs, upgradeStatus, WsClient } from "./helpers";

const SCREEN = "screen:0:0";
const WINDOW = "window:42:0";
const CONFIG = 1;
const KEY = 2;

const source = (id: string): DesktopSource => ({ id, kind: id.startsWith("window") ? "window" : "screen", name: id, appName: null, width: 1920, height: 1080, primary: id === SCREEN, thumbnail: true });
const info = (overrides: Partial<DesktopPublisherInfo> = {}): DesktopPublisherInfo => ({
  deviceName: "workstation",
  platform: "linux",
  displayServer: "x11",
  appVersion: "1.0.0",
  capabilities: { windows: true, input: true, inputReason: null, capture: true, captureReason: null, codecs: ["h264", "jpeg"] },
  policy: "ask",
  ...overrides,
});
const frame = (streamId: number, flags: number, text: string) => Buffer.concat([Buffer.of(streamId, flags), Buffer.from(text)]);

afterAll(() => removeTempDirs());

describe("desktop broker", () => {
  let clock = 1_000_000;
  let desktop: HostDesktop;
  let audit: DesktopAudit;

  afterEach(() => desktop.shutdown());

  function setup(options: HostDesktopOptions = {}): void {
    clock = 1_000_000;
    audit = new DesktopAudit(null, silentLogger, { now: () => clock });
    desktop = new HostDesktop(audit, silentLogger, { now: () => clock, statusWaitMs: 20, ...options });
  }

  function publisher(overrides: Partial<DesktopPublisherInfo> = {}) {
    const sent: DesktopDaemonMessage[] = [];
    const closes: number[] = [];
    const connection = desktop.attachPublisher({ send: (message) => sent.push(DesktopDaemonMessageSchema.parse(message)), close: (code) => closes.push(code) });
    const say = (message: DesktopPublisherMessage) => connection.message(JSON.stringify(message));
    say({ type: "hello", info: info(overrides) });
    const all = <T extends DesktopDaemonMessage["type"]>(type: T) => sent.filter((message): message is Extract<DesktopDaemonMessage, { type: T }> => message.type === type);
    return {
      sent,
      closes,
      say,
      all,
      binary: (data: Buffer) => connection.message(data),
      close: connection.close,
      last: <T extends DesktopDaemonMessage["type"]>(type: T) => {
        const message = all(type).at(-1);
        if (!message) throw new Error(`the daemon sent no ${type}`);
        return message;
      },
      decide: (viewerId: string, view: boolean, control = false) => say({ type: "decision", viewerId, view, control, message: null }),
    };
  }

  function viewer(request: Partial<DesktopViewRequest> = {}) {
    const messages: DesktopViewServerMessage[] = [];
    const frames: string[] = [];
    const closes: number[] = [];
    const socket = { buffered: 0 };
    const connection = desktop.attachViewer(
      {
        send: (message) => messages.push(DesktopViewServerMessageSchema.parse(message)),
        sendFrame: (data) => frames.push(Buffer.from(data).toString("latin1")),
        bufferedAmount: () => socket.buffered,
        close: (code) => closes.push(code),
      },
      { deviceId: "dvc_1", deviceName: "pixel", address: "100.64.0.9" },
      { sourceId: SCREEN, codec: "h264", control: false, ...request },
    );
    return {
      messages,
      frames,
      closes,
      socket,
      say: (message: unknown) => connection.message(JSON.stringify(message)),
      drained: connection.drained,
      close: connection.close,
      state: () => messages.filter((message) => message.type === "state").at(-1),
      states: () => messages.flatMap((message) => (message.type === "state" ? [message.state] : [])),
    };
  }

  function streaming(options: Partial<DesktopViewRequest> = {}, control = false) {
    const pub = publisher();
    const view = viewer(options);
    const viewerId = pub.last("request").viewer.viewerId;
    pub.decide(viewerId, true, control);
    const { streamId, codec } = pub.last("start-stream");
    pub.say({ type: "stream", streamId, codec, width: 1600, height: 900 });
    return { pub, view, viewerId, streamId };
  }

  const events = () => audit.list().map((entry) => entry.event);
  const move = { type: "input", event: { type: "move", x: 0.5, y: 0.5 } };

  test("asks the publisher, then streams once it allowed viewing", () => {
    setup();
    const pub = publisher();
    const view = viewer({ maxSize: 800 });
    expect(pub.last("request")).toMatchObject({ sourceId: SCREEN, control: false, viewer: { deviceId: "dvc_1", deviceName: "pixel", address: "100.64.0.9" } });
    expect(pub.all("start-stream")).toHaveLength(0);
    expect(view.states()).toEqual(["connecting", "waiting"]);
    pub.say({ type: "sources", sources: [source(SCREEN)] });
    pub.decide(pub.last("request").viewer.viewerId, true);
    const start = pub.last("start-stream");
    expect(start).toMatchObject({ sourceId: SCREEN, codec: "h264", maxSize: 800, maxFps: DESKTOP_LIMITS.defaultFps, bitRate: DESKTOP_LIMITS.defaultBitRate });
    pub.say({ type: "stream", streamId: start.streamId, codec: "h264", width: 800, height: 450 });
    expect(view.messages.find((message) => message.type === "meta")).toMatchObject({ width: 800, height: 450, deviceName: "workstation", source: { primary: true } });
    expect(view.state()).toMatchObject({ state: "streaming", control: false });
    pub.say({ type: "stream", streamId: start.streamId, codec: "h264", width: 400, height: 300 });
    expect(view.messages.at(-1)).toEqual({ type: "size", width: 400, height: 300 });
    expect(events()).toEqual(["publisher-connected", "view-requested", "view-granted"]);
    view.close();
    expect(pub.all("stop-stream")).toEqual([{ type: "stop-stream", streamId: start.streamId }]);
    expect(pub.all("viewer-left")).toHaveLength(1);
    expect(events().at(-1)).toBe("viewer-left");
  });

  test("a declined viewer is closed; a revoked one ends", () => {
    setup();
    const pub = publisher();
    const declined = viewer();
    pub.decide(pub.last("request").viewer.viewerId, false);
    expect(declined.state()).toMatchObject({ state: "denied" });
    expect(declined.closes).toEqual([1000]);
    const revoked = viewer();
    const { viewerId } = pub.last("request").viewer;
    pub.decide(viewerId, true);
    pub.decide(viewerId, false);
    expect(revoked.state()).toMatchObject({ state: "ended" });
    expect(desktop.viewerCount).toBe(0);
    expect(desktop.streamCount).toBe(0);
  });

  test("policy off refuses without asking", () => {
    setup();
    const pub = publisher({ policy: "off" });
    expect(viewer().state()).toMatchObject({ state: "denied", message: DESKTOP_MESSAGES.sharingOff });
    expect(pub.all("request")).toHaveLength(0);
  });

  test("an unanswered request is denied, an unanswered control request is dropped", async () => {
    setup({ approvalTimeoutMs: 30 });
    const pub = publisher();
    const waiting = viewer();
    await Bun.sleep(60);
    expect(waiting.state()).toMatchObject({ state: "denied", message: DESKTOP_MESSAGES.timeout });
    expect(waiting.closes).toEqual([1000]);
    expect(pub.all("viewer-left")).toHaveLength(1);
    const view = viewer();
    pub.decide(pub.last("request").viewer.viewerId, true);
    view.say({ type: "request-control" });
    expect(view.state()).toMatchObject({ controlPending: true });
    await Bun.sleep(60);
    expect(view.state()).toMatchObject({ controlPending: false, control: false, message: DESKTOP_MESSAGES.controlTimeout });
    expect(view.closes).toEqual([]);
    expect(pub.all("control-released")).toHaveLength(1);
  });

  test("a viewing session expires under policy ask", async () => {
    setup({ sessionTtlMs: 30 });
    const { view } = streaming();
    await Bun.sleep(60);
    expect(view.state()).toMatchObject({ state: "ended", message: DESKTOP_MESSAGES.expired });
  });

  test("input reaches the publisher only while control is granted", () => {
    setup();
    const { pub, view, viewerId, streamId } = streaming();
    view.say(move);
    view.say(move);
    expect(pub.all("input")).toHaveLength(0);
    expect(events().filter((event) => event === "input-rejected")).toHaveLength(1);
    view.say({ type: "request-control" });
    expect(pub.last("control-request").viewerId).toBe(viewerId);
    view.say(move);
    expect(pub.all("input")).toHaveLength(0);
    pub.decide(viewerId, true, true);
    expect(view.state()).toMatchObject({ state: "streaming", control: true, controlPending: false });
    view.say(move);
    expect(pub.all("input")).toEqual([{ type: "input", viewerId, streamId, sourceId: SCREEN, event: { type: "move", x: 0.5, y: 0.5 } }]);
    view.say({ type: "input", event: { type: "move", x: 2, y: 0 } });
    pub.decide(viewerId, true, false);
    view.say(move);
    expect(pub.all("input")).toHaveLength(1);
    pub.decide(viewerId, true, true);
    view.say({ type: "release-control" });
    view.say(move);
    expect(pub.all("input")).toHaveLength(1);
    expect(pub.all("control-released")).toHaveLength(1);
    expect(events()).toContain("control-revoked");
  });

  test("input over the rate is dropped and audited once per burst", () => {
    setup();
    const { pub, view } = streaming({ control: true }, true);
    const max = DESKTOP_LIMITS.maxInputPerSecond;
    for (let i = 0; i < max + 50; i++) view.say(move);
    expect(pub.all("input")).toHaveLength(max);
    for (let i = 0; i < 20; i++) {
      clock += 5;
      view.say(move);
      view.say(move);
    }
    const throttled = () => events().filter((event) => event === "input-throttled").length;
    expect(throttled()).toBe(1);
    clock += 1_000;
    const before = pub.all("input").length;
    for (let i = 0; i < max + 1; i++) view.say(move);
    expect(pub.all("input").length - before).toBe(max);
    expect(throttled()).toBe(2);
  });

  test("viewers of a source share a stream and a late one gets the config and the frames since the key frame", () => {
    setup();
    const { pub, view, streamId } = streaming();
    pub.binary(frame(streamId, CONFIG, "sps"));
    pub.binary(frame(streamId, KEY, "idr"));
    pub.binary(frame(streamId, 0, "p1"));
    const expected = ["\x01sps", "\x02idr", "\x00p1"];
    expect(view.frames).toEqual(expected);
    const late = viewer();
    pub.decide(pub.last("request").viewer.viewerId, true);
    expect(pub.all("start-stream")).toHaveLength(1);
    expect(late.frames).toEqual(expected);
    pub.binary(frame(streamId, 0, "p2"));
    expect(late.frames.at(-1)).toBe("\x00p2");
    view.close();
    expect(pub.all("stop-stream")).toHaveLength(0);
    late.close();
    expect(pub.all("stop-stream")).toHaveLength(1);
    viewer();
    pub.decide(pub.last("request").viewer.viewerId, true);
    expect(pub.last("start-stream").streamId).not.toBe(streamId);
  });

  test("JPEG frames are forwarded raw", () => {
    setup();
    const { pub, view, streamId } = streaming({ codec: "jpeg" });
    pub.binary(frame(streamId, 0, "jpeg"));
    expect(view.frames).toEqual(["jpeg"]);
  });

  test("a congested viewer lowers the bit rate, asks for a key frame when it drained and recovers slowly", () => {
    setup();
    const { pub, view, streamId } = streaming();
    pub.binary(frame(streamId, CONFIG, "sps"));
    pub.binary(frame(streamId, KEY, "idr"));
    view.socket.buffered = DESKTOP_LIMITS.backpressureBytes + 1;
    pub.binary(frame(streamId, 0, "p1"));
    expect(view.frames).toHaveLength(2);
    const first = pub.last("tune");
    expect(first.bitRate).toBeLessThan(DESKTOP_LIMITS.defaultBitRate);
    clock += 3_000;
    pub.binary(frame(streamId, 0, "p2"));
    const second = pub.last("tune");
    expect(second.bitRate).toBeLessThan(first.bitRate);
    view.socket.buffered = 0;
    view.drained();
    expect(pub.all("key-frame")).toHaveLength(1);
    pub.binary(frame(streamId, KEY, "idr2"));
    expect(view.frames.at(-1)).toBe("\x02idr2");
    clock += 11_000;
    pub.binary(frame(streamId, 0, "p3"));
    expect(pub.last("tune").bitRate).toBeGreaterThan(second.bitRate);
  });

  test("a stream that ended on the desktop tells its viewers", () => {
    setup();
    const { pub, view, streamId } = streaming();
    pub.say({ type: "stream-ended", streamId, reason: "source-gone", message: null });
    expect(view.state()).toMatchObject({ state: "source-gone" });
    expect(view.closes).toEqual([1000]);
    expect(pub.all("stop-stream")).toHaveLength(0);
  });

  test("viewers wait offline while the publisher is away and are asked for again", () => {
    setup();
    const { pub, view } = streaming({ control: true }, true);
    pub.close();
    expect(view.state()).toMatchObject({ state: "offline", control: false });
    expect(view.closes).toEqual([]);
    const back = publisher();
    expect(view.state()).toMatchObject({ state: "waiting", controlPending: true });
    expect(back.last("request")).toMatchObject({ sourceId: SCREEN, control: true });
    back.decide(back.last("request").viewer.viewerId, true);
    expect(back.all("start-stream")).toHaveLength(1);
  });

  test("a new publisher replaces the old one, whose late messages are ignored", () => {
    setup();
    const old = publisher();
    const view = viewer();
    const { viewerId } = old.last("request").viewer;
    const next = publisher();
    expect(old.closes).toEqual([4000]);
    old.decide(viewerId, true);
    old.close();
    expect(view.state()).toMatchObject({ state: "waiting" });
    expect(next.all("start-stream")).toHaveLength(0);
  });

  test("a silent publisher is pinged, then dropped", async () => {
    setup({ pingIntervalMs: 10, publisherTimeoutMs: 1_000 });
    const pub = publisher();
    await Bun.sleep(30);
    expect(pub.all("ping").length).toBeGreaterThan(0);
    clock += 2_000;
    await Bun.sleep(30);
    expect(pub.closes).toEqual([1001]);
    expect((await desktop.status()).available).toBe(false);
  });

  test("stop-all ends every viewer", () => {
    setup();
    const { pub, view } = streaming();
    const waiting = viewer({ sourceId: WINDOW });
    pub.say({ type: "stop-all" });
    for (const each of [view, waiting]) {
      expect(each.state()).toMatchObject({ state: "ended" });
      expect(each.closes).toEqual([1000]);
    }
    expect(desktop.viewerCount).toBe(0);
    expect(events().at(-1)).toBe("stop-all");
  });

  test("viewers are capped", () => {
    setup();
    publisher();
    for (let i = 0; i < DESKTOP_LIMITS.maxViewers; i++) viewer();
    const extra = viewer();
    expect(extra.messages).toEqual([{ type: "error", message: DESKTOP_MESSAGES.tooManyViewers }]);
    expect(extra.closes).toEqual([1013]);
  });

  test("status waits for fresh sources, then falls back to the cached ones", async () => {
    setup();
    expect(await desktop.status()).toMatchObject({ available: false, publisher: null, sources: [] });
    const pub = publisher();
    const pending = desktop.status();
    pub.say({ type: "sources", sources: [source(SCREEN)] });
    expect((await pending).sources).toEqual([source(SCREEN)]);
    expect(await desktop.status()).toMatchObject({ available: true, sources: [source(SCREEN)] });
    pub.say({ type: "thumbnail", sourceId: SCREEN });
    pub.binary(Buffer.from("thumb"));
    expect(desktop.thumbnail(SCREEN)?.toString()).toBe("thumb");
    pub.say({ type: "thumbnail", sourceId: SCREEN });
    pub.binary(Buffer.alloc(DESKTOP_LIMITS.maxThumbnailBytes + 1));
    expect(desktop.thumbnail(SCREEN)?.toString()).toBe("thumb");
    pub.say({ type: "sources", sources: [source(WINDOW)] });
    expect(desktop.thumbnail(SCREEN)).toBeNull();
  });
});

describe("desktop audit log", () => {
  const entry = (detail: string) => ({ event: "stop-all" as const, viewerId: null, deviceId: null, deviceName: null, sourceId: null, address: null, detail });

  test("appends JSONL (0600), rotates once and is read back", () => {
    const file = join(makeTempDir("desktop-audit"), "audit.jsonl");
    const log = new DesktopAudit(file, silentLogger, { maxFileBytes: 400, keep: 3 });
    for (let i = 0; i < 5; i++) log.record(entry(`n${i}`));
    expect(log.list().map((each) => each.detail)).toEqual(["n2", "n3", "n4"]);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(existsSync(`${file}.1`)).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(400);
    expect(new DesktopAudit(file, silentLogger).list().at(-1)?.detail).toBe("n4");
  });
});

describe("desktop publisher locality", () => {
  const loopback = { address: "127.0.0.1", port: 50_000 };
  const refusal = (headers: Record<string, string>, peer: typeof loopback | null, bind = "127.0.0.1", proxied: Parameters<typeof publisherRefusal>[3] = null) =>
    publisherRefusal(new Headers(headers), peer, bind, proxied);

  test("accepts this computer only", async () => {
    expect(await refusal({}, loopback)).toBeNull();
    expect(await refusal({}, { address: "::ffff:127.0.0.1", port: 1 })).toBeNull();
    expect(await refusal({}, { address: "100.64.0.1", port: 1 }, "100.64.0.1")).toBeNull();
    expect(await refusal({}, { address: "100.64.0.2", port: 1 }, "100.64.0.1")).toContain("this computer");
    expect(await refusal({}, null)).not.toBeNull();
    for (const name of ["X-Forwarded-For", "Tailscale-User-Login", "Forwarded"]) expect(await refusal({ [name]: "x" }, loopback)).toContain("proxy");
  });

  test("asks the embedded node who is behind a loopback connection", async () => {
    const answering = (status: number) => embeddedNodeWhois("/unused", async () => new Response("{}", { status }));
    expect(await refusal({}, loopback, "127.0.0.1", answering(404))).toBeNull();
    expect(await refusal({}, loopback, "127.0.0.1", answering(200))).toContain("this computer");
    expect(await refusal({}, loopback, "127.0.0.1", answering(503))).toContain("Could not verify");
    const down = embeddedNodeWhois("/unused", () => Promise.reject(new Error("down")));
    expect(await refusal({}, loopback, "127.0.0.1", down)).toContain("Could not verify");
  });
});

describe("host desktop API", () => {
  const DEVICE_TOKEN = "device-token-for-tests";
  let shell: HostShell | null = null;
  let config: HostConfig;
  let base = "";
  let token = "";

  afterEach(async () => {
    await shell?.stop();
    shell = null;
  });

  async function start(desktop: HostShellOptions["desktop"] = {}): Promise<void> {
    const dir = makeTempDir("host-desktop");
    const env = { HOME: dir, TESSERACT_HOST_SHELL_DIR: join(dir, "state"), PATH: "", TESSERACT_TAILNET_AUTOPAIR: "0" };
    config = loadHostConfig(env, { bind: "127.0.0.1", port: "0" });
    const store = new HostStateStore(config.stateDir, config.stateFile);
    token = store.ensureToken();
    new HostDeviceTokenStore(store).saveDevice({
      id: "dvc_phone",
      name: "Pixel",
      accountId: "tailnet:owner@example.com",
      service: "host-shell",
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      hash: createHash("sha256").update(DEVICE_TOKEN).digest("hex"),
    });
    shell = startHostShell(config, { logger: silentLogger, localLink: null, netnsIntervalMs: 0, desktop: { statusWaitMs: 500, ...desktop } });
    base = shell.url.href.replace(/\/$/, "");
  }

  async function call(method: string, path: string, auth: string | null, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; body: any }> {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { ...headers, ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  const ws = (path: string) => `${base.replace(/^http/, "ws")}${path}`;
  const publisherTicket = async () => (await call("POST", "/v1/desktop/publisher-ticket", token)).body.ticket as string;

  test("a publisher ticket needs the host token and a direct local connection", async () => {
    await start();
    const path = "/v1/desktop/publisher-ticket";
    expect((await call("POST", path, null)).status).toBe(401);
    expect((await call("POST", path, DEVICE_TOKEN)).status).toBe(403);
    expect((await call("POST", path, token, undefined, { "X-Forwarded-For": "100.64.0.9" })).status).toBe(403);
    expect((await call("POST", path, token)).status).toBe(200);
    expect((await call("GET", "/v1/desktop/audit", DEVICE_TOKEN)).status).toBe(403);
    expect((await call("GET", "/v1/desktop/audit", token)).body).toEqual([]);
  });

  test("a tailnet peer behind the embedded node cannot publish, even with the host token and a ticket", async () => {
    let verdict: "local" | "peer" = "local";
    await start({ proxied: async () => verdict });
    const ticket = await publisherTicket();
    verdict = "peer";
    expect((await call("POST", "/v1/desktop/publisher-ticket", token)).status).toBe(403);
    expect((await upgradeStatus(ws(`/v1/desktop/publish?ticket=${ticket}`))).status).toBe(403);
  });

  test("viewer tickets do not open the publisher socket", async () => {
    await start();
    const { ticket } = (await call("POST", "/v1/auth/ticket", DEVICE_TOKEN)).body;
    expect((await upgradeStatus(ws(`/v1/desktop/publish?ticket=${ticket}`))).status).toBe(401);
    expect((await upgradeStatus(ws(`/v1/desktop/view?ticket=${ticket}&source=bogus`))).status).toBe(400);
    const view = await WsClient.connect(ws(`/v1/desktop/view?ticket=${ticket}&source=${encodeURIComponent(SCREEN)}`));
    await view.waitFor<DesktopViewServerMessage>((message) => message.type === "state" && message.state === "offline");
    view.close();
  });

  test("publisher tickets are rate-limited", async () => {
    await start();
    let status = 200;
    for (let i = 0; i < 31; i++) status = (await call("POST", "/v1/desktop/publisher-ticket", token)).status;
    expect(status).toBe(429);
  });

  test("streams from the publisher to a phone and ends when the phone is unpaired", async () => {
    await start();
    expect((await call("GET", "/v1/desktop", null)).status).toBe(401);
    expect((await call("GET", "/v1/desktop", DEVICE_TOKEN)).body).toMatchObject({ available: false });

    const pub = await WsClient.connect(ws(`/v1/desktop/publish?ticket=${await publisherTicket()}`));
    pub.send({ type: "hello", info: info() });
    await pub.waitFor<DesktopDaemonMessage>((message) => message.type === "list-sources");
    pub.send({ type: "sources", sources: [source(SCREEN)] });
    pub.send({ type: "thumbnail", sourceId: SCREEN });
    pub.send(new Uint8Array([9, 9, 9]));
    const status = DesktopStatusSchema.parse((await call("GET", "/v1/desktop", DEVICE_TOKEN)).body);
    expect(status).toMatchObject({ available: true, sources: [{ id: SCREEN }] });
    const thumbnail = await fetch(`${base}/v1/desktop/sources/${encodeURIComponent(SCREEN)}/thumbnail`, { headers: { Authorization: `Bearer ${DEVICE_TOKEN}` } });
    expect(thumbnail.headers.get("content-type")).toBe("image/jpeg");
    expect([...new Uint8Array(await thumbnail.arrayBuffer())]).toEqual([9, 9, 9]);
    expect((await call("GET", `/v1/desktop/sources/${encodeURIComponent(WINDOW)}/thumbnail`, DEVICE_TOKEN)).status).toBe(404);

    const { ticket } = (await call("POST", "/v1/auth/ticket", DEVICE_TOKEN)).body;
    const view = await WsClient.connect(ws(`/v1/desktop/view?ticket=${ticket}&source=${encodeURIComponent(SCREEN)}&codec=h264&control=1`));
    const request = await pub.waitFor<Extract<DesktopDaemonMessage, { type: "request" }>>((message) => message.type === "request");
    expect(request).toMatchObject({ control: true, viewer: { deviceId: "dvc_phone", deviceName: "Pixel", address: "127.0.0.1" } });
    pub.send({ type: "decision", viewerId: request.viewer.viewerId, view: true, control: true, message: null });
    const { streamId } = await pub.waitFor<Extract<DesktopDaemonMessage, { type: "start-stream" }>>((message) => message.type === "start-stream");
    pub.send({ type: "stream", streamId, codec: "h264", width: 1600, height: 900 });
    pub.send(new Uint8Array(frame(streamId, CONFIG, "sps")));
    const big = 2 * 1024 * 1024;
    pub.send(new Uint8Array(Buffer.concat([Buffer.of(streamId, KEY), Buffer.alloc(big, 7)])));
    const key = await view.waitFor<Uint8Array>((message) => message instanceof Uint8Array && message[0] === KEY);
    expect(key.length).toBe(big + 1);
    view.send({ type: "input", event: { type: "text", text: "hi" } });
    await pub.waitFor<DesktopDaemonMessage>((message) => message.type === "input");

    expect((await call("DELETE", "/v1/auth/devices/dvc_phone", token)).status).toBe(204);
    await view.waitFor<DesktopViewServerMessage>((message) => message.type === "state" && message.state === "ended");
    expect((await view.closed).code).toBe(1000);
    const events = (await call("GET", "/v1/desktop/audit", token)).body.map((each: { event: string }) => each.event);
    expect(events).toEqual(["publisher-connected", "view-requested", "control-requested", "view-granted", "control-granted", "viewer-left"]);
    expect(readFileSync(join(config.stateDir, "desktop-audit.jsonl"), "utf8").trim().split("\n")).toHaveLength(6);
    pub.close();
  });

  test("an oversized viewer message closes its socket", async () => {
    await start();
    const { ticket } = (await call("POST", "/v1/auth/ticket", token)).body;
    const view = await WsClient.connect(ws(`/v1/desktop/view?ticket=${ticket}&source=${encodeURIComponent(SCREEN)}`));
    view.send(new Uint8Array(1024 * 1024 + 1));
    expect((await view.closed).code).toBe(1009);
  });

  test("serves the viewer page", async () => {
    await start();
    const page = await fetch(`${base}/ui/desktop`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
  });
});
