import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ConnectionConfig } from "../../shared/contracts/connection";

const state = vi.hoisted(() => ({
  configFile: "",
  isTest: false,
  fixtures: false,
  found: null as ConnectionConfig | null,
  saved: [] as unknown[],
  sandbox: true,
}));

vi.mock("electron", () => ({ app: {}, BrowserWindow: { getAllWindows: () => [] } }));
vi.mock("../context", () => ({
  mainContext: () => ({ configFile: state.configFile, isTest: state.isTest, fixtures: state.fixtures }),
}));
vi.mock("../windows/manager", () => ({}));
vi.mock("./features", () => ({
  hasFeature: () => state.sandbox,
  features: () => ({ sandbox: state.sandbox }),
}));
vi.mock("./idle", () => ({}));
vi.mock("../ipc/connection", () => ({
  rememberDiscovered: async (input: unknown) => {
    state.saved.push(input);
  },
}));
vi.mock("./onboarding", async () => {
  const { updateConfig } = await import("../../core/config");
  return {
    completeOnboardingFromDiscovery: () =>
      updateConfig(state.configFile, (data) => ({ ...data, onboarding: { version: 1, step: "finish", statuses: {}, completedAt: "now" } })),
  };
});
vi.mock("../../core/connection", () => ({
  hasOtherMachines: (data: { machines?: { direct?: boolean }[] }) => (data.machines ?? []).some((item) => !item.direct),
  isDirectConnection: (data: { machines?: { url: string; direct?: boolean }[] }, config: { apiUrl: string }) =>
    (data.machines ?? []).some((item) => item.direct === true && item.url === config.apiUrl),
  stackProject: (data: Record<string, { project?: string }>) => data.sandboxStack?.project ?? null,
  discoverHealthySandbox: vi.fn(async () => state.found),
}));

const { onboardingStepToResume } = await import("./commands");
const connection = await import("../../core/connection");

const FOUND: ConnectionConfig = {
  apiUrl: "http://127.0.0.1:7700",
  token: "t",
  name: "tesseract-test",
  pairingUrl: null,
  source: "docker",
  container: "tesseract-test-sandbox-1",
};

let dir = "";

function writeConfig(data: Record<string, unknown>): void {
  writeFileSync(state.configFile, JSON.stringify(data));
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tesseract-test-first-run-"));
  state.configFile = join(dir, "config.json");
  state.isTest = false;
  state.fixtures = false;
  state.found = null;
  state.saved = [];
  state.sandbox = true;
  vi.mocked(connection.discoverHealthySandbox).mockClear();
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("first-run discovery", () => {
  it("adopts a healthy running sandbox and skips the wizard", async () => {
    writeConfig({ sandboxStack: { project: "tesseract-test-x" } });
    state.found = FOUND;
    expect(await onboardingStepToResume()).toBeNull();
    expect(vi.mocked(connection.discoverHealthySandbox).mock.calls[0]?.[0].project).toBe("tesseract-test-x");
    expect(state.saved).toEqual([{ apiUrl: FOUND.apiUrl, token: "t", name: "tesseract-test", pairingUrl: null }]);
    expect(JSON.parse(readFileSync(state.configFile, "utf8")).onboarding.completedAt).toBe("now");
  });

  it("opens the wizard when nothing healthy is found", async () => {
    writeConfig({ onboarding: { step: "claude", statuses: {} } });
    expect(await onboardingStepToResume()).toBe("claude");
    expect(connection.discoverHealthySandbox).toHaveBeenCalledTimes(1);
    expect(state.saved).toEqual([]);
  });

  it("doesn't run discovery when onboarding is done or a connection exists", async () => {
    writeConfig({ onboarding: { completedAt: "2026-10-06T00:00:00Z" } });
    expect(await onboardingStepToResume()).toBeNull();
    writeConfig({ url: "http://127.0.0.1:7700", token: "t" });
    expect(await onboardingStepToResume()).toBeNull();
    expect(connection.discoverHealthySandbox).not.toHaveBeenCalled();
  });

  it("still opens the wizard on a fresh install whose only connection is direct access", async () => {
    const direct = { url: "http://127.0.0.1:7702", token: "t" };
    writeConfig({ ...direct, directAdopted: true, machines: [{ ...direct, local: true, direct: true }] });
    expect(await onboardingStepToResume()).toBe("welcome");
    writeConfig({ ...direct, directAdopted: true, machines: [{ ...direct, local: true, direct: true }, { url: "http://127.0.0.1:7700", token: "t", local: true }] });
    expect(await onboardingStepToResume()).toBeNull();
  });

  it("never discovers in test or fixture profiles", async () => {
    writeConfig({});
    state.found = FOUND;
    state.isTest = true;
    expect(await onboardingStepToResume()).toBe("welcome");
    state.isTest = false;
    state.fixtures = true;
    expect(await onboardingStepToResume()).toBe("welcome");
    expect(connection.discoverHealthySandbox).not.toHaveBeenCalled();
  });

  it("never probes Docker for a sandbox and resumes hidden steps at the start without the sandbox feature", async () => {
    state.sandbox = false;
    state.found = FOUND;
    writeConfig({ onboarding: { step: "docker", statuses: {} } });
    expect(await onboardingStepToResume()).toBe("welcome");
    writeConfig({ onboarding: { step: "claude", statuses: {} } });
    expect(await onboardingStepToResume()).toBe("claude");
    expect(connection.discoverHealthySandbox).not.toHaveBeenCalled();
  });
});
