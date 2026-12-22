import { DESKTOP_LIMITS, DesktopPublisherMessageSchema, type DesktopPolicy, type DesktopPublisherInfo, type DesktopPublisherMessage } from "@tesseract/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GRANT_MEMORY_MS, PORTAL_SOURCE_ID, REPLACED_CLOSE_CODE } from "./constants";
import { joinNalUnits, splitConfig, splitNalUnits, StreamFramer } from "./nal";
import { controlVerdict, viewVerdict } from "./policy";
import { backoffMs, DesktopPublisher, publisherUrls, socketUrl, type PublisherSocket } from "./publisher";
import { DesktopSession } from "./session";
import { displayServer, mapSources, portalSource, portalTarget, type CapturedDisplay } from "./sources";

const bytes = (...values: number[]) => Uint8Array.from(values);

describe("NAL splitting", () => {
  const sps = bytes(0x67, 1, 2);
  const pps = bytes(0x68, 3);
  const idr = bytes(0x65, 9, 0, 0, 3, 1);

  it("splits 3 and 4 byte start codes", () => {
    const mixed = bytes(0, 0, 0, 1, ...sps, 0, 0, 1, ...pps, 0, 0, 0, 1, ...idr);
    expect(splitNalUnits(mixed)).toEqual([sps, pps, idr]);
    expect(splitConfig(mixed)).toEqual({ config: joinNalUnits([sps, pps]), picture: joinNalUnits([idr]) });
  });

  it("sends the config alone, only when it changed", () => {
    const framer = new StreamFramer();
    const key = joinNalUnits([sps, pps, idr]);
    expect(framer.h264(4, true, key).map((message) => [message[0], message[1]])).toEqual([
      [4, 1],
      [4, 2],
    ]);
    expect(framer.h264(4, true, key).map((message) => message[1])).toEqual([2]);
    expect(framer.h264(4, false, bytes(0, 0, 0, 1, 0x41)).map((message) => message[1])).toEqual([0]);
    expect(framer.h264(5, true, key)).toHaveLength(2);
    framer.reset(4);
    expect(framer.h264(4, true, key)).toHaveLength(2);
    expect(framer.jpeg(6, bytes(0xff, 0xd8))).toEqual([bytes(6, 2, 0xff, 0xd8)]);
  });
});

describe("policy", () => {
  it("decides viewing and control separately", () => {
    const table = (["off", "ask", "view", "control"] as DesktopPolicy[]).map((policy) => [viewVerdict(policy), controlVerdict(policy, true), controlVerdict(policy, false)]);
    expect(table).toEqual([
      ["deny", "deny", "deny"],
      ["ask", "ask", "deny"],
      ["allow", "ask", "deny"],
      ["allow", "allow", "deny"],
    ]);
  });
});

describe("sources", () => {
  const displays: CapturedDisplay[] = [
    { id: "11", label: "Left", primary: false, rect: { x: 0, y: 0, width: 1920, height: 1080 }, width: 1920, height: 1080 },
    { id: "22", label: "", primary: true, rect: { x: 1920, y: 0, width: 2560, height: 1440 }, width: 2560, height: 1440 },
  ];
  const source = (id: string, name: string, displayId = "") => ({ id, name, displayId, thumbnail: null });

  it("puts the primary screen first and maps screens by display id", () => {
    const entries = mapSources([source("window:77:0", "Editor"), source("screen:0:0", "Screen 1", "11"), source("screen:1:0", "Screen 2", "22")], displays);
    expect(entries.map((entry) => [entry.source.id, entry.source.name, entry.source.primary])).toEqual([
      ["screen:1:0", "Screen 2", true],
      ["screen:0:0", "Left", false],
      ["window:77:0", "Editor", false],
    ]);
    expect(entries[0]?.target).toEqual({ kind: "screen", rect: displays[1]!.rect });
    expect(entries[2]?.target).toEqual({ kind: "window", nativeId: "77" });
  });

  it("leaves out untitled windows, our own prompt and malformed ids, and caps the list", () => {
    const many = Array.from({ length: 100 }, (_, index) => source(`window:${index + 1}:0`, "x".repeat(500)));
    const entries = mapSources([source("window:900:0", " "), source("window:901:1", "Prompt"), source("window:a b:0", "Bad"), ...many], displays, new Set(["window:901:1"]));
    expect(entries).toHaveLength(DESKTOP_LIMITS.maxSources);
    expect(entries.every((entry) => entry.source.name.length === DESKTOP_LIMITS.maxSourceNameLength)).toBe(true);
  });

  it("drops an oversized thumbnail", () => {
    const [entry] = mapSources([{ ...source("window:1:0", "A"), thumbnail: new Uint8Array(DESKTOP_LIMITS.maxThumbnailBytes + 1) }], displays);
    expect(entry?.source.thumbnail).toBe(false);
  });

  it("publishes one placeholder on Wayland and guesses the picked screen by size", () => {
    expect(portalSource(displays).map((entry) => entry.source.id)).toEqual([PORTAL_SOURCE_ID]);
    expect(portalTarget(displays, { width: 1920, height: 1080 })).toEqual({ kind: "screen", rect: displays[0]!.rect });
    expect(portalTarget(displays, { width: 5, height: 5 })).toEqual({ kind: "screen", rect: displays[1]!.rect });
    expect(displayServer("linux", { XDG_SESSION_TYPE: "wayland" })).toBe("wayland");
    expect(displayServer("linux", { XDG_SESSION_TYPE: "x11", WAYLAND_DISPLAY: "wayland-0" })).toBe("x11");
    expect(displayServer("darwin", { WAYLAND_DISPLAY: "wayland-0" })).toBeNull();
  });
});

describe("DesktopSession", () => {
  const SOURCE = "screen:0:0";
  const OTHER = "window:7:0";
  let policy: DesktopPolicy;
  let inputProblem: string | null;
  let sent: DesktopPublisherMessage[];
  let prepare: () => Promise<void>;
  const inject = vi.fn();
  const release = vi.fn();
  const capture = { start: vi.fn(), stop: vi.fn(), keyFrame: vi.fn(), tune: vi.fn() };
  let session: DesktopSession;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    policy = "ask";
    inputProblem = null;
    sent = [];
    prepare = () => Promise.resolve();
    session = new DesktopSession({
      send: (message) => void sent.push(DesktopPublisherMessageSchema.parse(message)),
      policy: () => policy,
      inputProblem: () => inputProblem,
      source: (id) =>
        Promise.resolve([SOURCE, OTHER].includes(id) ? { id, kind: "screen", name: "Screen 1", appName: null, width: 1, height: 1, primary: true, thumbnail: false } : null),
      prepare: () => prepare(),
      capture,
      input: { inject, release },
      audit: () => undefined,
      onChange: () => undefined,
    });
  });
  afterEach(() => vi.useRealTimers());

  const settle = () => vi.advanceTimersByTimeAsync(0);
  const decisions = (viewerId: string) => sent.flatMap((message) => (message.type === "decision" && message.viewerId === viewerId ? [[message.view, message.control]] : []));

  async function request(viewerId: string, options: { control?: boolean; sourceId?: string; deviceId?: string; address?: string } = {}) {
    const { control = true, sourceId = SOURCE, deviceId = "phone", address = "100.64.0.7" } = options;
    session.handle({ type: "request", viewer: { viewerId, deviceId, deviceName: "Pixel", address }, sourceId, control });
    await settle();
  }
  async function answer(value: "view" | "control" | "deny") {
    const [approval] = session.approvals();
    session.answer(approval!.id, value);
    await settle();
  }
  function input(viewerId: string, sourceId = SOURCE) {
    inject.mockClear();
    session.handle({ type: "input", viewerId, streamId: 1, sourceId, event: { type: "move", x: 0, y: 0 } });
    return inject.mock.calls.length > 0;
  }
  const startStream = (sourceId = SOURCE) => session.handle({ type: "start-stream", streamId: 1, sourceId, codec: "h264", maxSize: 1600, maxFps: 30, bitRate: 4_000_000 });
  const leave = (viewerId: string) => session.handle({ type: "viewer-left", viewerId });
  /** The daemon's sequence when the socket of a controlling viewer closes. */
  const disconnect = (viewerId: string) => {
    session.handle({ type: "control-released", viewerId, leaving: true });
    leave(viewerId);
  };

  it("asks, and lets input through only after control was allowed", async () => {
    await request("v1");
    expect(session.approvals()).toMatchObject([{ kind: "view", control: true, sourceName: "Screen 1", deviceName: "Pixel" }]);
    startStream();
    expect(sent.at(-1)).toMatchObject({ type: "stream-ended", reason: "error" });
    expect(input("v1")).toBe(false);
    await answer("control");
    startStream();
    expect(capture.start).toHaveBeenCalledOnce();
    expect(decisions("v1")).toEqual([[true, true]]);
    expect(input("v1")).toBe(true);
    expect(input("v1", OTHER)).toBe(false);
    expect(input("v2")).toBe(false);
  });

  it("denies when nobody answers in time, when the source is unknown and when the policy is off", async () => {
    await request("v1");
    await vi.advanceTimersByTimeAsync(DESKTOP_LIMITS.approvalTimeoutMs);
    expect(session.approvals()).toEqual([]);
    await request("v2", { sourceId: "window:404:0" });
    policy = "off";
    await request("v3");
    for (const viewer of ["v1", "v2", "v3"]) expect(decisions(viewer)).toEqual([[false, false]]);
  });

  it("applies the view and control policies", async () => {
    policy = "view";
    await request("v1");
    expect(decisions("v1")).toEqual([[true, false]]);
    expect(session.approvals()).toMatchObject([{ kind: "control" }]);
    await answer("deny");
    expect(decisions("v1").at(-1)).toEqual([true, false]);
    policy = "control";
    await request("v2", { deviceId: "tablet" });
    expect(decisions("v2")).toEqual([[true, true]]);
  });

  it("never grants control when input cannot work", async () => {
    policy = "control";
    inputProblem = "no xdotool";
    await request("v1");
    expect(sent.at(-1)).toMatchObject({ view: true, control: false, message: "no xdotool" });
    session.handle({ type: "control-request", viewerId: "v1" });
    expect(sent.at(-1)).toMatchObject({ view: true, control: false, message: "no xdotool" });
  });

  it("stops input at once on revoke and lifts held input", async () => {
    policy = "control";
    await request("v1");
    startStream();
    expect(input("v1")).toBe(true);
    session.revokeControl("v1");
    expect(input("v1")).toBe(false);
    expect(release).toHaveBeenCalledWith("v1");
    expect(sent.at(-1)).toMatchObject({ type: "decision", view: true, control: false });
  });

  it("holds everybody's input while a prompt is open", async () => {
    await request("v1");
    await answer("control");
    startStream();
    await request("v2", { deviceId: "tablet" });
    expect(release).toHaveBeenCalledWith("v1");
    expect(input("v1")).toBe(false);
    await answer("deny");
    expect(input("v1")).toBe(true);
  });

  it("stops captures and forgets everyone on stop sharing", async () => {
    await request("v1");
    await answer("control");
    startStream();
    session.stopAll("test");
    expect(sent.at(-1)).toEqual({ type: "stop-all" });
    expect(capture.stop).toHaveBeenCalledWith(1);
    expect(session.activeViewers()).toEqual([]);
    expect(input("v1")).toBe(false);
  });

  it("closes the prompt when the viewer leaves", async () => {
    await request("v1");
    leave("v1");
    expect(session.approvals()).toEqual([]);
  });

  describe("a phone that comes back", () => {
    async function granted(value: "view" | "control" = "control") {
      await request("v1");
      await answer(value);
    }

    it("resumes view and control without a prompt", async () => {
      await granted();
      disconnect("v1");
      expect(release).toHaveBeenCalledWith("v1");
      await vi.advanceTimersByTimeAsync(GRANT_MEMORY_MS - 1_000);
      await request("v2");
      expect(session.approvals()).toEqual([]);
      expect(decisions("v2")).toEqual([[true, true]]);
    });

    it("asks again after two minutes, and after one use", async () => {
      await granted();
      disconnect("v1");
      await request("v2");
      await request("v3");
      expect(session.approvals()).toHaveLength(1);
      session.denyAll();
      await request("v4");
      await answer("view");
      leave("v4");
      await vi.advanceTimersByTimeAsync(GRANT_MEMORY_MS);
      await request("v5", { control: false });
      expect(session.approvals()).toHaveLength(1);
    });

    it("is another device, address or source: asks", async () => {
      for (const change of [{ deviceId: "tablet" }, { address: "100.64.0.8" }, { sourceId: OTHER }]) {
        await granted();
        disconnect("v1");
        await request("v2", change);
        expect(decisions("v2")).toEqual([]);
        session.stopAll("next");
      }
    });

    it("never gets more than it held", async () => {
      await granted("view");
      leave("v1");
      await request("v2");
      expect(decisions("v2")).toEqual([[true, false]]);
      expect(session.approvals()).toMatchObject([{ kind: "control" }]);
    });

    it("gets no control it did not ask for", async () => {
      await granted();
      disconnect("v1");
      await request("v2", { control: false });
      expect(decisions("v2")).toEqual([[true, false]]);
    });

    it("keeps only viewing after the phone released control", async () => {
      await granted();
      session.handle({ type: "control-released", viewerId: "v1" });
      leave("v1");
      await request("v2", { control: false });
      expect(decisions("v2")).toEqual([[true, false]]);
      leave("v2");
      await request("v3");
      expect(decisions("v3")).toEqual([[true, false]]);
    });

    it("keeps only viewing after control was revoked", async () => {
      await granted();
      session.revokeControl("v1");
      leave("v1");
      await request("v2");
      expect(decisions("v2")).toEqual([[true, false]]);
      expect(session.approvals()).toMatchObject([{ kind: "control" }]);
    });

    it("loses a remembered control when the same phone is revoked elsewhere", async () => {
      await granted();
      disconnect("v1");
      await request("v2", { sourceId: OTHER });
      await answer("control");
      session.revokeControl("v2");
      await request("v3");
      expect(decisions("v3")).toEqual([[true, false]]);
    });

    it.each([
      ["deny", async () => (await request("x", { sourceId: OTHER }), await answer("deny"))],
      ["stop sharing", async () => session.stopAll("test")],
      ["a policy change", async () => session.policyChanged()],
      ["losing the daemon", async () => session.reset()],
    ])("asks again after %s", async (_name, clear) => {
      await granted();
      disconnect("v1");
      await clear();
      await request("v2");
      expect(decisions("v2")).toEqual([]);
      expect(session.approvals()).toHaveLength(1);
    });

    it("asks again when the grant is cleared while capture gets ready", async () => {
      await granted();
      disconnect("v1");
      let ready: () => void = () => undefined;
      prepare = () => new Promise((resolve) => (ready = resolve));
      await request("v2");
      session.policyChanged();
      ready();
      await settle();
      expect(decisions("v2")).toEqual([]);
      expect(session.approvals()).toHaveLength(1);
    });

    it("cannot stretch a session past its first grant", async () => {
      await granted();
      await vi.advanceTimersByTimeAsync(DESKTOP_LIMITS.sessionTtlMs - 60_000);
      disconnect("v1");
      await request("v2");
      expect(decisions("v2")).toEqual([[true, true]]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(decisions("v2").at(-1)).toEqual([false, false]);
      await request("v3");
      expect(decisions("v3")).toEqual([]);
    });
  });
});

describe("DesktopPublisher", () => {
  const info: DesktopPublisherInfo = {
    deviceName: "desk",
    platform: "linux",
    displayServer: "x11",
    appVersion: "1",
    policy: "ask",
    capabilities: { windows: true, input: true, inputReason: null, capture: true, captureReason: null, codecs: ["jpeg"] },
  };
  let sockets: (PublisherSocket & { sent: unknown[]; url: string })[];
  let statuses: number[];
  let asked: { url: string; authorization: string }[];
  const states: string[] = [];
  const onMessage = vi.fn();
  const onDisconnect = vi.fn();
  let publisher: DesktopPublisher;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    sockets = [];
    statuses = [];
    asked = [];
    states.length = 0;
    publisher = new DesktopPublisher({
      info: () => Promise.resolve(info),
      urls: (url) => [url],
      onMessage,
      onDisconnect,
      onState: (state) => void states.push(state),
      fetch: (async (url: string, init: RequestInit) => {
        asked.push({ url, authorization: (init.headers as Record<string, string>).authorization ?? "" });
        const status = statuses.shift() ?? 200;
        return new Response(JSON.stringify({ ticket: "t 1" }), { status });
      }) as unknown as typeof fetch,
      connect: (url) => {
        const socket = { url, sent: [] as unknown[], bufferedAmount: 0, binaryType: "", onopen: null, onmessage: null, onclose: null, onerror: null, close: vi.fn(), send: (data: unknown) => void socket.sent.push(data) };
        sockets.push(socket);
        return socket;
      },
    });
  });
  afterEach(() => {
    publisher.setEndpoint(null);
    vi.useRealTimers();
  });

  const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
  async function open() {
    publisher.setEndpoint({ url: "http://100.64.0.1:7701", token: "host" });
    await settle();
    sockets.at(-1)!.onopen!(undefined as never);
  }

  it("gets a ticket with the host token, says hello first and answers pings", async () => {
    await open();
    expect(asked).toEqual([{ url: "http://100.64.0.1:7701/v1/desktop/publisher-ticket", authorization: "Bearer host" }]);
    expect(sockets[0]!.url).toMatch(/^ws:\/\/100\.64\.0\.1:7701\/v1\/desktop\/publish\?ticket=t(%20|\+)1$/);
    sockets[0]!.onmessage!({ data: '{"type":"ping"}' });
    sockets[0]!.onmessage!({ data: '{"type":"bogus"}' });
    sockets[0]!.onmessage!({ data: '{"type":"stop-stream","streamId":3}' });
    expect(sockets[0]!.sent.map((text) => (JSON.parse(text as string) as { type: string }).type)).toEqual(["hello", "pong"]);
    expect(onMessage).toHaveBeenCalledExactlyOnceWith({ type: "stop-stream", streamId: 3 });
  });

  it("retries a refusal with backoff", async () => {
    statuses = [403, 403];
    publisher.setEndpoint({ url: "http://100.64.0.1:7701", token: "host" });
    await settle();
    expect(asked).toHaveLength(1);
    await settle(1_000);
    expect(asked).toHaveLength(2);
    await settle(1_999);
    expect(asked).toHaveLength(2);
    await settle(1);
    expect(sockets).toHaveLength(1);
    expect(backoffMs(20)).toBe(30_000);
  });

  it("reconnects after a drop, but not after a newer publisher took over", async () => {
    await open();
    sockets[0]!.onclose!({ code: 1006 });
    expect(onDisconnect).toHaveBeenCalledOnce();
    await settle(1_000);
    expect(sockets).toHaveLength(2);
    sockets[1]!.onopen!(undefined as never);
    sockets[1]!.onclose!({ code: REPLACED_CLOSE_CODE });
    await settle(10 * 60_000);
    expect(sockets).toHaveLength(2);
    expect(states.at(-1)).toBe("replaced");
  });

  it("goes to the bind address, never through tailscale serve", () => {
    expect(publisherUrls("http://100.64.0.1:7701", 7701, [])).toEqual(["http://100.64.0.1:7701"]);
    expect(publisherUrls("https://desk.tail.ts.net:8443", 7701, ["192.168.1.4", "100.64.0.1", "100.200.0.1", "::1"])).toEqual([
      "http://100.64.0.1:7701",
      "http://127.0.0.1:7701",
    ]);
    expect(publisherUrls("nonsense", 7701, [])).toEqual([]);
    expect(socketUrl("https://a/", "/v1")).toBe("wss://a/v1");
  });
});
