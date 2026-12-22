import { sampleHostIosStatus, sampleSimDevice } from "@tesseract/protocol/fixtures";
import { describe, expect, it } from "vitest";
import type { HostShellState } from "../../../shared/contracts/hostShell";
import { emulatorBusy, hostAccess, hostGate, simulatorBusy } from "./model";

const state = (patch: Partial<HostShellState> = {}): HostShellState => ({
  status: "running",
  pairing: { link: "tesseract://host", url: "http://127.0.0.1:7701", name: "box" },
  error: null,
  log: [],
  autostart: false,
  ...patch,
});

describe("hostAccess", () => {
  it("maps daemon states", () => {
    expect(hostAccess(null)).toBe("loading");
    expect(hostAccess(state({ status: "stopped" }))).toBe("stopped");
    expect(hostAccess(state({ status: "stopping" }))).toBe("stopped");
    expect(hostAccess(state({ status: "starting" }))).toBe("starting");
    expect(hostAccess(state({ status: "failed" }))).toBe("failed");
  });

  it("needs a host", () => {
    expect(hostAccess(state({ pairing: null }))).toBe("noHost");
    expect(hostAccess(state({ status: "external" }))).toBe("ready");
  });
});

describe("hostGate", () => {
  it("has no gate when ready", () => {
    expect(hostGate("ready")).toBeNull();
  });

  it("starts a stopped daemon and shows the failure message", () => {
    expect(hostGate("stopped")).toMatchObject({ action: "start", actionLabel: "Start host shell" });
    expect(hostGate("failed", "EADDRINUSE")).toMatchObject({ message: "EADDRINUSE", action: "preferences" });
    expect(hostGate("starting")).toMatchObject({ loading: true, action: null });
    expect(hostGate("noHost")).toMatchObject({ title: "No host shell for this machine", action: "preferences", loading: false });
  });
});

describe("polling", () => {
  it("polls faster while the emulator changes state", () => {
    expect(emulatorBusy(null)).toBe(false);
    expect(simulatorBusy(null)).toBe(false);
    expect(simulatorBusy(sampleHostIosStatus)).toBe(false);
    expect(simulatorBusy({ ...sampleHostIosStatus, devices: [{ ...sampleSimDevice, state: "booting" }] })).toBe(true);
  });
});
