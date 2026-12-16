import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ quitting: false }));
const service = vi.hoisted(() => ({ restart: vi.fn(async () => undefined), ensure: vi.fn(), syncAll: vi.fn() }));

vi.mock("electron", () => ({ app: { isPackaged: false, getPath: () => "/tmp", getAppPath: () => "/tmp" } }));
vi.mock("../context", () => ({ mainContext: () => ({ fixtures: false, isTest: false, paths: {} }) }));
vi.mock("../app/lifecycle", () => ({ isQuitting: () => state.quitting }));
vi.mock("../ipc/connection", () => ({ adoptDirectMachine: vi.fn(), provideDirectAccess: vi.fn() }));
vi.mock("./host-tailnet", () => ({ hostTailnetDaemonEnv: () => ({}) }));
vi.mock("../../core/host-workspace", async (original) => ({
  ...(await original<typeof import("../../core/host-workspace")>()),
  HostWorkspaceService: class {
    restart = service.restart;
    ensure = service.ensure;
    syncAll = service.syncAll;
  },
}));

const { restartDirectAccess } = await import("./direct-access");

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("TESSERACT_DISABLE_DISCOVERY", "");
  service.ensure.mockRejectedValue(new Error("not in this test"));
});

describe.skipIf(process.platform === "win32")("restartDirectAccess", () => {
  it("applies changed Tesseract Network URLs", async () => {
    state.quitting = false;
    await restartDirectAccess();
    expect(service.restart).toHaveBeenCalledTimes(1);
  });

  it("does nothing when they go away because the app quits", async () => {
    state.quitting = true;
    await restartDirectAccess();
    expect(service.restart).not.toHaveBeenCalled();
  });
});
