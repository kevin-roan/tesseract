import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FEATURES } from "../../../shared/features";
import { invokeChannel } from "../../../shared/ipc";

type Listener = (event: unknown, ...args: unknown[]) => unknown;

const state = vi.hoisted(() => ({ handlers: new Map<string, (...args: never[]) => unknown>(), starts: [] as string[], stops: [] as string[] }));

vi.mock("electron", () => ({
  app: {},
  BrowserWindow: { fromWebContents: () => null },
  ipcMain: {
    handle: (channel: string, listener: Listener) => state.handlers.set(channel, listener),
    removeHandler: (channel: string) => state.handlers.delete(channel),
  },
}));
vi.mock("./trust", () => ({ isTrustedSender: () => true }));
vi.mock("./events", () => ({ serviceEmitter: () => ({ emit: () => undefined }) }));
vi.mock("../../services/features", () => ({ features: () => DEFAULT_FEATURES }));

const service = (name: string) => ({
  default: {
    service: name,
    handlers: { list: () => name },
    lifecycle: {
      start: () => {
        state.starts.push(name);
        return () => void state.stops.push(name);
      },
    },
  },
});

vi.mock("./modules", () => ({ MODULES: { a: service("app"), b: service("containers"), c: service("syncback") } }));

const { registerIpc } = await import("./registry");
const call = (name: "containers" | "syncback") => (state.handlers.get(invokeChannel(name, "list" as never)) as Listener)({ sender: {} });

beforeEach(() => {
  state.handlers.clear();
  state.starts.length = 0;
  state.stops.length = 0;
});

describe("registerIpc with the sandbox feature off", () => {
  it("starts containers once, on the first call, and stops it again", async () => {
    const stop = await registerIpc();
    expect(state.starts).toEqual(["app"]);
    expect(await Promise.all([call("containers"), call("containers")])).toEqual([
      { ok: true, value: "containers" },
      { ok: true, value: "containers" },
    ]);
    expect(state.starts).toEqual(["app", "containers"]);
    await stop();
    expect(state.stops).toEqual(["containers", "app"]);
  });

  it("answers the other sandbox services without starting them", async () => {
    await registerIpc();
    expect(await call("syncback")).toEqual({ ok: true, value: "syncback" });
    expect(state.starts).toEqual(["app"]);
  });
});
