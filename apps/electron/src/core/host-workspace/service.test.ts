import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceMovedError } from "./runner";
import { HostWorkspaceService } from "./service";

const mocks = vi.hoisted(() => ({
  linkRepo: vi.fn(),
  readPairing: vi.fn(),
  ensureWorkspaceRunning: vi.fn(),
  runningAccountIds: vi.fn(),
  stopWorkspace: vi.fn(),
  stopUnmanaged: vi.fn(),
  workspaceBusy: vi.fn(),
  workspaceHealthy: vi.fn(),
  workspaceOutdated: vi.fn(),
}));

vi.mock("./runner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./runner")>()),
  linkRepo: mocks.linkRepo,
  readPairing: mocks.readPairing,
  ensureWorkspaceRunning: mocks.ensureWorkspaceRunning,
  runningAccountIds: mocks.runningAccountIds,
  stopWorkspace: mocks.stopWorkspace,
  stopUnmanaged: mocks.stopUnmanaged,
  workspaceBusy: mocks.workspaceBusy,
  workspaceHealthy: mocks.workspaceHealthy,
  workspaceOutdated: mocks.workspaceOutdated,
}));

const RUNNER = { command: ["tesseract-controller"], env: {}, logFile: "/tmp/host-workspace.log" };
const PAIRING = { link: "tesseract://pair?url=http%3A%2F%2F100.64.0.1%3A7702&token=ws-token&name=pc%20(host)", url: "http://100.64.0.1:7702", localUrl: "http://100.64.0.1:7702", name: "pc (host)" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.linkRepo.mockResolvedValue({ id: "app", path: "/home/me/app", created: true });
  mocks.readPairing.mockResolvedValue(PAIRING);
  mocks.ensureWorkspaceRunning.mockResolvedValue(false);
  mocks.runningAccountIds.mockResolvedValue(["claude"]);
  mocks.stopWorkspace.mockResolvedValue(undefined);
  mocks.workspaceBusy.mockResolvedValue(false);
  mocks.workspaceHealthy.mockResolvedValue(false);
  mocks.workspaceOutdated.mockResolvedValue(false);
});

describe("HostWorkspaceService", () => {
  it("links the host copy under the project id and returns the controller", async () => {
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [] });
    const target = await service.open({ projectId: "app", hostPath: "/home/me/app" });
    expect(mocks.linkRepo).toHaveBeenCalledWith(RUNNER, "/home/me/app", { id: "app", restore: true });
    expect(mocks.ensureWorkspaceRunning).toHaveBeenCalledWith(RUNNER, PAIRING.localUrl);
    expect(target).toEqual({ projectId: "app", apiUrl: PAIRING.localUrl, token: "ws-token", name: "pc (host)" });
    await service.open({ projectId: "app", hostPath: "/home/me/app" });
    expect(mocks.linkRepo).toHaveBeenCalledTimes(2);
    expect(mocks.readPairing).toHaveBeenCalledTimes(1);
  });

  it("links every synced project and logs failures instead of throwing", async () => {
    const warn = vi.fn();
    const links = [
      { projectId: "a", hostPath: "/x/a" },
      { projectId: "b", hostPath: "/x/b" },
    ];
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => links, warn });
    await service.syncAll();
    expect(mocks.linkRepo.mock.calls.map((call) => call[2])).toEqual([{ id: "a" }, { id: "b" }]);
    expect(mocks.ensureWorkspaceRunning).toHaveBeenCalledTimes(1);
    mocks.ensureWorkspaceRunning.mockRejectedValueOnce(new Error("no tailscale"));
    await service.syncAll();
    expect(warn).toHaveBeenCalledWith("host workspace sync failed: no tailscale");
  });

  it("restarts a running controller that has other Claude accounts than the sandbox", async () => {
    const runner = { ...RUNNER, env: { TESSERACT_CLAUDE_ACCOUNTS: "personal=/home/me/.claude-personal" } };
    const service = new HostWorkspaceService({ runner: () => runner, links: async () => [] });
    await service.open({ projectId: "app", hostPath: "/home/me/app" });
    expect(mocks.runningAccountIds).toHaveBeenCalledWith(PAIRING.localUrl, "ws-token");
    expect(mocks.stopWorkspace).toHaveBeenCalledWith(runner, PAIRING.localUrl);
    expect(mocks.ensureWorkspaceRunning).toHaveBeenCalledTimes(2);

    vi.clearAllMocks();
    mocks.ensureWorkspaceRunning.mockResolvedValue(false);
    mocks.runningAccountIds.mockResolvedValue(["claude-personal", "claude"]);
    await service.open({ projectId: "app", hostPath: "/home/me/app" });
    expect(mocks.stopWorkspace).not.toHaveBeenCalled();
  });

  describe("when the daemon env changes", () => {
    const URL_ENV = { TESSERACT_HOST_WORKSPACE_BIND: "127.0.0.1", TESSERACT_HOST_WORKSPACE_PUBLIC_URL: "http://pc.tesseract.internal:7702" };
    const served = { ...PAIRING, url: URL_ENV.TESSERACT_HOST_WORKSPACE_PUBLIC_URL, localUrl: "http://127.0.0.1:7702" };
    const other = { bind: "100.64.0.1", publicUrl: "http://100.64.0.1:7702" };
    const runner = { ...RUNNER, env: URL_ENV };

    it("leaves a controller alone that already has the bind and public URL", async () => {
      mocks.readPairing.mockResolvedValue({ ...served, running: { bind: "127.0.0.1", publicUrl: served.url } });
      await new HostWorkspaceService({ runner: () => runner, links: async () => [] }).restart();
      expect(mocks.stopWorkspace).not.toHaveBeenCalled();
    });

    it("never stops a busy one, and moves it on a later check once idle", async () => {
      mocks.readPairing.mockResolvedValue({ ...served, running: other });
      mocks.workspaceBusy.mockResolvedValue(true);
      const service = new HostWorkspaceService({ runner: () => runner, links: async () => [] });
      await service.restart();
      await service.ensure();
      expect(mocks.stopWorkspace).not.toHaveBeenCalled();
      mocks.workspaceBusy.mockResolvedValue(false);
      await service.ensure();
      expect(mocks.stopWorkspace).toHaveBeenCalledTimes(1);
      await service.ensure();
      expect(mocks.stopWorkspace).toHaveBeenCalledTimes(1);
    });

    it("goes back to the default URL only from the one it had set", async () => {
      let env: Record<string, string> = URL_ENV;
      mocks.readPairing.mockResolvedValue({ ...served, running: { bind: "127.0.0.1", publicUrl: served.url } });
      const service = new HostWorkspaceService({ runner: () => ({ ...RUNNER, env }), links: async () => [] });
      await service.restart();
      env = {};
      await service.restart();
      expect(mocks.stopWorkspace).toHaveBeenCalledTimes(1);
      mocks.stopWorkspace.mockClear();
      const foreign = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [] });
      await foreign.restart();
      expect(mocks.stopWorkspace).not.toHaveBeenCalled();
    });
  });

  it("reads the pairing again after the controller did not answer", async () => {
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [] });
    mocks.ensureWorkspaceRunning.mockRejectedValueOnce(new Error("no answer"));
    await expect(service.ensure()).rejects.toThrow("no answer");
    const local = { ...PAIRING, url: "http://127.0.0.1:7702", localUrl: "http://127.0.0.1:7702" };
    mocks.readPairing.mockResolvedValue(local);
    expect((await service.ensure()).localUrl).toBe(local.localUrl);
  });

  it("follows a controller that already runs at another address", async () => {
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [] });
    const local = { ...PAIRING, url: "http://127.0.0.1:7702", localUrl: "http://127.0.0.1:7702" };
    mocks.ensureWorkspaceRunning.mockRejectedValueOnce(new WorkspaceMovedError(PAIRING.localUrl));
    mocks.readPairing.mockResolvedValueOnce(PAIRING).mockResolvedValue(local);
    expect((await service.ensure()).localUrl).toBe(local.localUrl);
    expect((await service.open({ projectId: "app", hostPath: "/home/me/app" })).apiUrl).toBe(local.localUrl);
  });

  it("uses the id the controller gave the folder and never brings a removed project back", async () => {
    mocks.linkRepo.mockResolvedValue({ id: "app-2", path: "/home/me/app", created: false });
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [{ projectId: "app", hostPath: "/home/me/app" }] });
    await service.syncAll();
    expect((await service.open({ projectId: "app", hostPath: "/home/me/app" })).projectId).toBe("app-2");
    expect(mocks.linkRepo.mock.calls.map((call) => call[2])).toEqual([{ id: "app" }, { id: "app", restore: true }]);
    const warn = vi.fn();
    mocks.linkRepo.mockResolvedValue({ id: "gone", path: "/home/me/gone", created: false, skipped: "removed" });
    await new HostWorkspaceService({ runner: () => RUNNER, links: async () => [{ projectId: "gone", hostPath: "/home/me/gone" }], warn }).syncAll();
    expect(warn).not.toHaveBeenCalled();
    await expect(service.open({ projectId: "gone", hostPath: "/home/me/gone" })).rejects.toThrow(/removed/);
  });

  it("hands a controller it started over to the login service", async () => {
    let managed = false;
    const service = new HostWorkspaceService({ runner: () => ({ ...RUNNER, managed: async () => managed }), links: async () => [] });
    mocks.ensureWorkspaceRunning.mockResolvedValueOnce(true);
    await service.ensure();
    managed = true;
    mocks.workspaceBusy.mockResolvedValue(true);
    await service.ensure();
    expect(mocks.stopUnmanaged).not.toHaveBeenCalled();
    mocks.workspaceBusy.mockResolvedValue(false);
    await service.ensure();
    await service.ensure();
    expect(mocks.stopUnmanaged).toHaveBeenCalledTimes(1);
  });

  it("runs without synced projects", async () => {
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [] });
    await service.syncAll();
    expect(mocks.linkRepo).not.toHaveBeenCalled();
    expect(mocks.ensureWorkspaceRunning).toHaveBeenCalledTimes(1);
  });

  it("restarts an idle loopback controller once the tailnet is up", async () => {
    vi.useFakeTimers({ now: 1_000_000_000 });
    const local = { ...PAIRING, url: "http://127.0.0.1:7702", localUrl: "http://127.0.0.1:7702" };
    mocks.readPairing.mockResolvedValue(local);
    mocks.workspaceHealthy.mockResolvedValue(true);
    const tailnetUp = vi.fn(async () => false);
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [], tailnetUp });
    expect((await service.ensure()).localUrl).toBe(local.localUrl);
    await service.ensure();
    expect(tailnetUp).toHaveBeenCalledTimes(1);
    tailnetUp.mockResolvedValue(true);
    vi.advanceTimersByTime(600_000);
    mocks.workspaceBusy.mockResolvedValueOnce(true);
    await service.ensure();
    expect(mocks.stopWorkspace).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600_000);
    mocks.readPairing.mockResolvedValue(PAIRING);
    expect((await service.ensure()).localUrl).toBe(PAIRING.localUrl);
    expect(mocks.stopWorkspace).toHaveBeenCalledWith(RUNNER, local.localUrl);
    vi.useRealTimers();
  });

  it("replaces an outdated controller only when it is idle", async () => {
    mocks.workspaceOutdated.mockResolvedValue(true);
    mocks.workspaceBusy.mockResolvedValue(true);
    const service = new HostWorkspaceService({ runner: () => RUNNER, links: async () => [] });
    await service.ensure();
    expect(mocks.stopWorkspace).not.toHaveBeenCalled();
    mocks.workspaceBusy.mockResolvedValue(false);
    await service.ensure();
    expect(mocks.stopWorkspace).toHaveBeenCalledWith(RUNNER, PAIRING.localUrl);
  });
});
