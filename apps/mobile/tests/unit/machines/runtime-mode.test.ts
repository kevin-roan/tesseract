import type { Health } from "@tesseract/protocol";

import { groupOf, localSandboxLinks, machineGroups, otherMode, runtimePair, runtimeTarget } from "@/features/machines/utils/runtime-mode";

describe("runtimePair", () => {
  const workspaces = { sbx: "wsp" };
  const paired = ["sbx", "wsp", "other"];

  it("is sandbox mode on a sandbox with a linked host workspace", () => {
    expect(runtimePair("sbx", workspaces, paired)).toEqual({ mode: "sandbox", sandboxId: "sbx", hostId: "wsp" });
  });

  it("is host mode on the host workspace linked from a sandbox", () => {
    expect(runtimePair("wsp", workspaces, paired)).toEqual({ mode: "host", sandboxId: "sbx", hostId: "wsp" });
  });

  it("is null without a pair, or when the counterpart is no longer paired", () => {
    expect(runtimePair("other", workspaces, paired)).toBeNull();
    expect(runtimePair("sbx", workspaces, ["sbx"])).toBeNull();
    expect(runtimePair(null, workspaces, paired)).toBeNull();
    expect(runtimePair("sbx", { sbx: "sbx" }, paired)).toBeNull();
  });

  it("targets the machine of the chosen mode", () => {
    const pair = { mode: "sandbox" as const, sandboxId: "sbx", hostId: "wsp" };
    expect(runtimeTarget(pair, "host")).toBe("wsp");
    expect(runtimeTarget(pair, "sandbox")).toBe("sbx");
  });
});

describe("machineGroups", () => {
  it("folds a sandbox and its host workspace into one computer named by the host", () => {
    expect(machineGroups(["sbx", "wsp", "other"], { sbx: "wsp" })).toEqual([
      { id: "wsp", sandboxId: "sbx", hostId: "wsp", memberIds: ["wsp", "sbx"] },
      { id: "other", sandboxId: null, hostId: null, memberIds: ["other"] },
    ]);
  });

  it("keeps unlinked or half-paired entries on their own", () => {
    expect(machineGroups(["sbx"], { sbx: "wsp" })).toEqual([{ id: "sbx", sandboxId: null, hostId: null, memberIds: ["sbx"] }]);
  });

  it("finds the computer of either side", () => {
    const groups = machineGroups(["sbx", "wsp"], { sbx: "wsp" });
    expect(groupOf(groups, "sbx")?.id).toBe("wsp");
    expect(groupOf(groups, "wsp")?.id).toBe("wsp");
    expect(groupOf(groups, null)).toBeNull();
    expect(otherMode("sandbox")).toBe("host");
  });
});

describe("localSandboxLinks", () => {
  const health = (fields: Partial<Health>): Health => ({ ok: true, version: "1", protocolVersion: 1, sandboxId: "x", runtime: "sandbox", ...fields });

  it("links a host workspace to the paired sandbox it names", () => {
    expect(
      localSandboxLinks([
        { id: "a", health: health({ sandboxId: "pc-sandbox" }) },
        { id: "b", health: health({ sandboxId: "pc", runtime: "host", localSandbox: "pc-sandbox" }) },
        { id: "c", health: health({ sandboxId: "other" }) },
      ]),
    ).toEqual([["a", "b"]]);
  });

  it("falls back to the saved machine key of an unreachable sandbox", () => {
    expect(
      localSandboxLinks([
        { id: "a", machineKey: "sandbox:pc-sandbox", health: null },
        { id: "b", health: health({ runtime: "host", localSandbox: "pc-sandbox" }) },
      ]),
    ).toEqual([["a", "b"]]);
  });

  it("links nothing without a matching sandbox", () => {
    expect(localSandboxLinks([{ id: "b", health: health({ runtime: "host", localSandbox: "pc-sandbox" }) }])).toEqual([]);
    expect(localSandboxLinks([{ id: "a", machineKey: "host:pc-sandbox", health: null }, { id: "b", health: health({ runtime: "host", localSandbox: "pc-sandbox" }) }])).toEqual([]);
  });
});
