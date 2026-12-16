import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureWorkspaceRunning, WorkspaceMovedError } from "./runner";

const exit = vi.hoisted(() => ({ code: null as number | null }));
const spawn = vi.hoisted(() =>
  vi.fn(() => ({
    on: (event: string, listener: (code: number) => void) => {
      if (event === "exit" && exit.code !== null) listener(exit.code);
    },
    unref: vi.fn(),
  })),
);
const runCommand = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", async (original) => ({ ...(await original<typeof import("node:child_process")>()), spawn }));
vi.mock("../process", async (original) => ({ ...(await original<typeof import("../process")>()), runCommand }));
vi.mock("node:fs", async (original) => ({ ...(await original<typeof import("node:fs")>()), mkdirSync: vi.fn(), openSync: vi.fn(() => 1) }));
vi.mock("../docker/system", async (original) => ({ ...(await original<typeof import("../docker/system")>()), abortableSleep: async () => undefined }));

const RUNNER = { command: ["tesseract-controller"], env: {}, logFile: "/tmp/x.log" };
const URL = "http://127.0.0.1:7702";
const down = () => Promise.reject(new Error("down"));
const up = { ok: true } as Response;

function pairing(running: unknown): void {
  const value = { link: "tesseract://pair?x", url: URL, localUrl: URL, name: "pc", ...(running === undefined ? {} : { running }) };
  runCommand.mockResolvedValue({ code: 0, stdout: JSON.stringify(value), stderr: "" });
}

describe("ensureWorkspaceRunning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exit.code = null;
    pairing(null);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("does not launch after a single missed health check", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(down).mockResolvedValue(up));
    expect(await ensureWorkspaceRunning(RUNNER, URL)).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
  });

  it("launches once several checks failed and nothing is recorded as running", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(down).mockImplementationOnce(down).mockImplementationOnce(down).mockResolvedValue(up));
    expect(await ensureWorkspaceRunning(RUNNER, URL)).toBe(true);
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it("does not launch a second controller while the recorded one is alive", async () => {
    pairing({ bind: "100.64.0.1", publicUrl: "http://100.64.0.1:7702" });
    vi.stubGlobal("fetch", vi.fn(down));
    await expect(ensureWorkspaceRunning(RUNNER, URL)).rejects.toThrow(/running/);
    expect(spawn).not.toHaveBeenCalled();
  });

  it("does not launch when ownership went to the service meanwhile", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(down).mockImplementationOnce(down).mockImplementationOnce(down).mockResolvedValue(up));
    expect(await ensureWorkspaceRunning({ ...RUNNER, managed: async () => true }, URL)).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
  });

  it("takes exit code 3 for a controller someone else just started", async () => {
    exit.code = 3;
    vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(down).mockImplementationOnce(down).mockImplementationOnce(down).mockImplementationOnce(down).mockResolvedValue(up));
    expect(await ensureWorkspaceRunning(RUNNER, URL)).toBe(false);
  });

  it("reports the move when that controller listens elsewhere", async () => {
    exit.code = 3;
    const moved = { link: "tesseract://pair?x", url: "http://100.64.0.1:7702", localUrl: "http://100.64.0.1:7702", name: "pc", running: { bind: "100.64.0.1", publicUrl: "http://100.64.0.1:7702" } };
    const idle = { ...moved, url: URL, localUrl: URL, running: null };
    runCommand.mockResolvedValueOnce({ code: 0, stdout: JSON.stringify(idle), stderr: "" }).mockResolvedValue({ code: 0, stdout: JSON.stringify(moved), stderr: "" });
    vi.stubGlobal("fetch", vi.fn(down));
    await expect(ensureWorkspaceRunning(RUNNER, URL)).rejects.toBeInstanceOf(WorkspaceMovedError);
  });
});
