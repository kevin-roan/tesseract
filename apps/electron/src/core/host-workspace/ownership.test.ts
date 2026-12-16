import { describe, expect, it, vi } from "vitest";
import { serviceManaged, serviceQuery } from "./ownership";
import { ensureWorkspaceRunning, stopWorkspace } from "./runner";

const spawn = vi.hoisted(() => vi.fn());
const runCommand = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", async (original) => ({ ...(await original<typeof import("node:child_process")>()), spawn }));
vi.mock("../process", async (original) => ({ ...(await original<typeof import("../process")>()), runCommand }));

describe("service ownership", () => {
  it("asks the service manager", async () => {
    expect(serviceQuery("linux", 1000)?.args).toContain("tesseract-direct.service");
    expect(serviceQuery("darwin", 501)?.args).toEqual(["print", "gui/501/dev.tesseract.direct"]);
    expect(await serviceManaged({}, "linux", async () => ({ code: 0 }))).toBe(true);
    expect(await serviceManaged({}, "linux", async () => ({ code: 1 }))).toBe(false);
    expect(await serviceManaged({}, "win32", async () => ({ code: 0 }))).toBe(false);
  });

  it("neither stops nor starts a service-managed controller", async () => {
    const runner = { command: ["tesseract-controller"], env: {}, logFile: "/tmp/x.log", managed: async () => true };
    await stopWorkspace(runner, "http://127.0.0.1:1");
    expect(runCommand).not.toHaveBeenCalled();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("restarting")).mockResolvedValue({ ok: true }));
    expect(await ensureWorkspaceRunning(runner, "http://127.0.0.1:1")).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
