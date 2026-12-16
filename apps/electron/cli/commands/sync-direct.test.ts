import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCli, tempSandbox, type Sandbox } from "../testing";

const mocks = vi.hoisted(() => ({ runCommand: vi.fn(), spawn: vi.fn() }));

vi.mock("../../src/core/process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../src/core/process")>()),
  runCommand: mocks.runCommand,
}));

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: mocks.spawn,
}));

const PAIRING = { link: "tesseract://pair?url=x&token=t&name=box%20(host)", url: "http://100.64.0.1:7702", localUrl: "http://100.64.0.1:7702", name: "box (host)" };

let sandbox: Sandbox;

function respond(...outputs: unknown[]): void {
  for (const output of outputs) mocks.runCommand.mockResolvedValueOnce({ code: 0, stdout: `${JSON.stringify(output)}\n`, stderr: "", timedOut: false });
}

function writeConfig(data: unknown): void {
  mkdirSync(dirname(sandbox.configFile), { recursive: true });
  writeFileSync(sandbox.configFile, JSON.stringify(data));
}

beforeEach(() => {
  sandbox = tempSandbox({ TESSERACT_CONTROLLER_COMMAND: "tesseract-controller", TESSERACT_DISABLE_DISCOVERY: "1" });
  mocks.runCommand.mockResolvedValue({ code: 1, stdout: "", stderr: "", timedOut: false });
  mocks.spawn.mockReturnValue({ on: vi.fn(), unref: vi.fn() });
});

afterEach(() => {
  sandbox.cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("tesseract --sync", () => {
  it("opens the directory with direct access on this computer, without a sandbox", async () => {
    respond({ id: "app", path: sandbox.root, created: true }, PAIRING);
    const fetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetch);
    const result = await runCli(sandbox, ["--sync"]);
    expect(result.code).toBe(0);
    expect(mocks.runCommand.mock.calls[0]?.[1]).toEqual(["host", "workspace", "add", expect.any(String), "--json"]);
    expect(result.out[0]).toBe(`Opened ${sandbox.root} as project app on this computer (direct access, nothing copied)`);
    expect(result.out.at(-1)).toContain("--device NAME");
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/sync"))).toBe(false);
  });

  it("says projects are automatic without the sandbox feature, and still opens the folder", async () => {
    respond({ id: "app", path: sandbox.root, created: true }, PAIRING);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    const result = await runCli({ ...sandbox, env: { ...sandbox.env, TESSERACT_FEATURES: "" } }, ["--sync"]);
    expect(result.code).toBe(0);
    expect(result.out[0]).toContain("as project app on this computer");
    expect(result.out.at(-1)).toContain("show up in Tesseract by themselves");
  });

  it("does the same for tesseract sync push", async () => {
    respond({ id: "app", path: sandbox.root, created: false }, PAIRING);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    const result = await runCli(sandbox, ["sync", "push"]);
    expect(result.code).toBe(0);
    expect(result.out[0]).toContain("is project app on this computer");
  });

  it("rejects --confidential without a device", async () => {
    const result = await runCli(sandbox, ["--sync", "--confidential"]);
    expect(result.code).toBe(64);
    expect(result.err.join("\n")).toContain("--device NAME");
    expect(mocks.runCommand).not.toHaveBeenCalled();
  });

  it("names the saved devices when --device matches none", async () => {
    writeConfig({ machines: [{ url: "http://100.64.0.9:7700", name: "Studio", token: "t" }] });
    const result = await runCli(sandbox, ["--sync", "--device", "laptop"]);
    expect(result.code).toBe(1);
    expect(result.err.join("\n")).toContain("no device named 'laptop'; saved devices: Studio, sandbox");
    expect(mocks.runCommand).not.toHaveBeenCalled();
  });

  it("refuses the direct machine as a device", async () => {
    writeConfig({ machines: [{ url: "http://127.0.0.1:7702", name: "Here", token: "t", direct: true, local: true }] });
    const result = await runCli(sandbox, ["--sync", "--device=here"]);
    expect(result.code).toBe(1);
    expect(result.err.join("\n")).toContain("Here is this computer (direct access)");
  });

  it("copies to the named device with --device", async () => {
    writeConfig({ machines: [{ url: "http://100.64.0.9:7700", name: "Studio", token: "secret" }] });
    writeFileSync(join(sandbox.root, "a.txt"), "a");
    const fetch = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetch);
    const result = await runCli(sandbox, ["--sync", "--device", "studio"]);
    expect(mocks.runCommand.mock.calls.some(([, args]) => (args as string[])[0] === "host")).toBe(false);
    expect(result.out[0]).toContain("on Studio");
    expect(String(fetch.mock.calls[0]?.[0])).toMatch(/^http:\/\/100\.64\.0\.9:7700\/v1\/projects\/[^/]+\/sync/);
    expect(result.code).toBe(1);
  });
});
