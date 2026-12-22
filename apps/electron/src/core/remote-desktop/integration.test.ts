import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { restPaths, wsPaths, type DesktopStatus } from "@tesseract/protocol";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { findBun, HostShellService, hostToken, resolveControllerCommand } from "../host";
import { frameMessage } from "./nal";
import { DesktopPublisher, publisherUrls } from "./publisher";
import { DesktopSession } from "./session";
import { mapSources, type SourceEntry } from "./sources";

const REPO = resolve(__dirname, "..", "..", "..", "..", "..");
const TIMEOUT = { timeout: 20_000, interval: 25 };

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });
}

describe.skipIf(!findBun(process.env, process.platform, undefined) || process.platform === "win32")("remote desktop against the real daemon", () => {
  const display = { id: "1", label: "Main", primary: true, rect: { x: 0, y: 0, width: 800, height: 600 }, width: 800, height: 600 };
  const thumbnail = Uint8Array.from([0xff, 0xd8, 1]);
  const entries: SourceEntry[] = mapSources([{ id: "screen:0:0", name: "Screen 1", displayId: "1", thumbnail }], [display]);
  const injected = vi.fn();
  let dir: string;
  let url: string;
  let service: HostShellService;
  let publisher: DesktopPublisher;
  let session: DesktopSession;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "tesseract-test-desktop-"));
    const port = await freePort();
    url = `http://127.0.0.1:${port}`;
    const env = {
      ...process.env,
      TESSERACT_HOST_SHELL_DIR: join(dir, "state"),
      TESSERACT_HOST_SHELL_PORT: String(port),
      TESSERACT_HOST_SHELL_BIND: "127.0.0.1",
      TESSERACT_HOST_SHELL_PUBLIC_URL: url,
      TESSERACT_ANDROID_SDK_ROOT: join(dir, "no-sdk"),
      TESSERACT_TAILNET_WHOIS_SOCKET: undefined,
      TESSERACT_CONTROLLER_COMMAND: undefined,
    };
    service = new HostShellService({
      command: () => resolveControllerCommand({ env, resourcesPath: null, packaged: false, repoRoot: REPO, platform: process.platform }),
      env: () => env,
      platform: process.platform,
      onChange: () => undefined,
    });
    await service.start();
    await vi.waitFor(() => expect(service.state().status).toBe("running"), TIMEOUT);
    await vi.waitFor(() => expect(service.state().pairing).not.toBeNull(), TIMEOUT);

    session = new DesktopSession({
      send: (message) => publisher.send(message),
      policy: () => "ask",
      inputProblem: () => null,
      source: (id) => Promise.resolve(entries.find((entry) => entry.source.id === id)?.source ?? null),
      prepare: () => Promise.resolve(),
      capture: {
        start: ({ streamId, codec }) => {
          publisher.send({ type: "stream", streamId, codec, width: 800, height: 600 });
          publisher.sendBinary(frameMessage(streamId, 2, Uint8Array.from([0xff, 0xd8, 42])));
        },
        stop: () => undefined,
        keyFrame: () => undefined,
        tune: () => undefined,
      },
      input: { inject: injected, release: () => undefined },
      audit: () => undefined,
      onChange: () => undefined,
    });
    publisher = new DesktopPublisher({
      info: () =>
        Promise.resolve({
          deviceName: "desk",
          platform: "linux",
          displayServer: "x11",
          appVersion: "1",
          policy: "ask",
          capabilities: { windows: true, input: true, inputReason: null, capture: true, captureReason: null, codecs: ["jpeg"] },
        }),
      urls: (pairingUrl) => publisherUrls(pairingUrl, port, []),
      onMessage: (message) => {
        if (message.type !== "list-sources") return session.handle(message);
        publisher.send({ type: "sources", sources: entries.map((entry) => entry.source) });
        publisher.send({ type: "thumbnail", sourceId: "screen:0:0" });
        publisher.sendBinary(thumbnail);
      },
      onState: () => undefined,
      onDisconnect: () => session.reset(),
    });
    publisher.setEndpoint({ url, token: hostToken(service.state().pairing!.link) });
    await vi.waitFor(() => expect(publisher.connected()).toBe(true), TIMEOUT);
  }, 60_000);

  afterAll(async () => {
    publisher?.setEndpoint(null);
    await service?.shutdown();
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  function api(path: string, method = "GET") {
    return fetch(`${url}${path}`, { method, headers: { authorization: `Bearer ${service.access().token}` } });
  }

  async function view(control: "0" | "1") {
    const { ticket } = (await (await api(restPaths.authTicket(), "POST")).json()) as { ticket: string };
    const query = `${wsPaths.desktopView({ source: "screen:0:0", codec: "jpeg", control })}&ticket=${encodeURIComponent(ticket)}`;
    const socket = new WebSocket(`${url.replace("http", "ws")}${query}`);
    socket.binaryType = "arraybuffer";
    const frames: Uint8Array[] = [];
    let state: Record<string, unknown> = {};
    socket.onmessage = ({ data }) => {
      if (typeof data !== "string") frames.push(new Uint8Array(data as ArrayBuffer));
      else {
        const message = JSON.parse(data) as Record<string, unknown>;
        if (message.type === "state") state = message;
      }
    };
    return { socket, frames, state: () => state };
  }

  it("lists sources, streams after approval, gates input and resumes a returning phone", async () => {
    await vi.waitFor(async () => {
      const status = (await (await api(restPaths.desktop())).json()) as DesktopStatus;
      expect(status).toMatchObject({ available: true, sources: [{ id: "screen:0:0", name: "Main" }] });
      const image = await api(restPaths.desktopSourceThumbnail("screen:0:0"));
      expect(new Uint8Array(await image.arrayBuffer())).toEqual(thumbnail);
    }, TIMEOUT);

    const first = await view("1");
    await vi.waitFor(() => expect(session.approvals()).toHaveLength(1), TIMEOUT);
    expect(first.state()).toMatchObject({ state: "waiting" });
    session.answer(session.approvals()[0]!.id, "control");
    await vi.waitFor(() => expect(first.frames).toEqual([Uint8Array.from([0xff, 0xd8, 42])]), TIMEOUT);
    expect(first.state()).toMatchObject({ state: "streaming", control: true });

    first.socket.send(JSON.stringify({ type: "input", event: { type: "move", x: 0.5, y: 0.5 } }));
    await vi.waitFor(() => expect(injected).toHaveBeenCalledOnce(), TIMEOUT);

    first.socket.close();
    await vi.waitFor(() => expect(session.activeViewers()).toEqual([]), TIMEOUT);
    const second = await view("1");
    await vi.waitFor(() => expect(second.state()).toMatchObject({ state: "streaming", control: true }), TIMEOUT);
    expect(session.approvals()).toEqual([]);

    session.revokeControl(session.activeViewers()[0]!.viewerId);
    await vi.waitFor(() => expect(second.state()).toMatchObject({ control: false }), TIMEOUT);
    session.stopAll("test");
    await vi.waitFor(() => expect(second.state()).toMatchObject({ state: "ended" }), TIMEOUT);
    await vi.waitFor(() => expect(second.socket.readyState).toBe(WebSocket.CLOSED), TIMEOUT);

    const third = await view("0");
    await vi.waitFor(() => expect(session.approvals()).toHaveLength(1), TIMEOUT);
    third.socket.close();
  }, 60_000);
});
