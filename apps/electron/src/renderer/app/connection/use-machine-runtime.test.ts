// @vitest-environment-options {"url":"http://localhost/?features=sandbox"}
import { describe, expect, it } from "vitest";
import type { ConnectionConfig, SavedMachine } from "../../../shared/contracts/connection";
import { pagesBySection } from "../registry/pages";
import { INITIAL_CONNECTION_STATE } from "./constants";
import { isSandboxMachine, machineRuntime } from "./use-machine-runtime";
import { sandboxName } from "./view";

const config: ConnectionConfig = { apiUrl: "http://127.0.0.1:7702", token: "t", name: null, pairingUrl: null, source: "file" };
const machine: SavedMachine = { id: config.apiUrl, apiUrl: config.apiUrl, name: null, active: true, local: true, direct: true, status: "online", host: null };
const health = { ok: true as const, version: "1", protocolVersion: 1 as const, sandboxId: "arch", runtime: "host" as const };

describe("machine runtime", () => {
  it("comes from the controller, else from the saved direct machine", () => {
    expect(machineRuntime({ ...INITIAL_CONNECTION_STATE, config, health })).toBe("host");
    expect(machineRuntime({ ...INITIAL_CONNECTION_STATE, config, machines: [machine] })).toBe("host");
    expect(machineRuntime({ ...INITIAL_CONNECTION_STATE, config, machines: [machine], health: { ...health, runtime: "sandbox" } })).toBe("sandbox");
    expect(machineRuntime(INITIAL_CONNECTION_STATE)).toBe("sandbox");
  });

  it("knows a local sandbox while it is down, and leaves an unreached remote machine undecided", () => {
    const sandbox = { ...machine, direct: undefined };
    expect(isSandboxMachine({ ...INITIAL_CONNECTION_STATE, config, machines: [sandbox] })).toBe(true);
    expect(isSandboxMachine({ ...INITIAL_CONNECTION_STATE, config, machines: [machine] })).toBe(false);
    expect(isSandboxMachine({ ...INITIAL_CONNECTION_STATE, config, machines: [{ ...sandbox, local: false }] })).toBe(false);
    expect(isSandboxMachine({ ...INITIAL_CONNECTION_STATE, config, machines: [{ ...sandbox, local: false }], health: { ...health, runtime: "sandbox" } })).toBe(true);
    expect(isSandboxMachine({ ...INITIAL_CONNECTION_STATE, config, machines: [sandbox], health })).toBe(false);
    expect(isSandboxMachine(INITIAL_CONNECTION_STATE)).toBe(false);
  });

  it("names direct access after this computer and hides sandbox pages", () => {
    expect(sandboxName({ config, health, machines: [machine] })).toBe("This computer");
    const ids = (host: boolean) => pagesBySection(host).flatMap((group) => group.pages.map((page) => page.id));
    expect(ids(false)).toContain("display");
    expect(ids(true)).not.toContain("display");
  });
});
