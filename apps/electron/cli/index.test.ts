import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runCli, tempSandbox, type Sandbox } from "./testing";
import { CLI_VERSION } from "./version";

let sandbox: Sandbox;

beforeEach(() => {
  sandbox = tempSandbox();
});

afterEach(() => sandbox.cleanup());

describe("tesseract cli dispatch", () => {
  it("prints help without arguments", async () => {
    const { code, out } = await runCli(sandbox, []);
    expect(code).toBe(0);
    expect(out[0]).toMatch(/^usage: tesseract/);
    expect(out.join("\n")).toContain("sandbox");
    expect(out.join("\n")).toContain("--sync-status");
  });

  it("prints command help", async () => {
    const viaHelp = await runCli(sandbox, ["help", "android"]);
    const viaFlag = await runCli(sandbox, ["android", "--help"]);
    expect(viaHelp.out).toEqual(viaFlag.out);
    expect(viaHelp.out.join("\n")).toContain("tesseract android avd create");
  });

  it("explains that --get runs inside the sandbox", async () => {
    const { code, err } = await runCli(sandbox, ["--get"]);
    expect(code).toBe(1);
    expect(err[0]).toContain("on this computer use tesseract --sync");
  });

  it("rejects unknown flags and commands", async () => {
    expect((await runCli(sandbox, ["--bogus"])).code).toBe(64);
    expect((await runCli(sandbox, ["frobnicate"])).code).toBe(64);
    expect((await runCli(sandbox, ["pull"])).code).toBe(64);
    const scoped = await runCli(sandbox, ["status", "--volumes"]);
    expect(scoped.code).toBe(64);
    expect(scoped.err[0]).toContain("--volumes");
  });

  it("reports usage errors as JSON with --json", async () => {
    const { code, out } = await runCli(sandbox, ["--bogus", "--json"]);
    expect(code).toBe(64);
    expect(JSON.parse(out.join("\n"))).toMatchObject({ ok: false, error: { code: "invalid_argument" } });
  });

  it("prints the version as text and JSON", async () => {
    expect((await runCli(sandbox, ["version"])).out).toEqual([`tesseract ${CLI_VERSION}`]);
    expect((await runCli(sandbox, ["--version"])).out).toEqual([`tesseract ${CLI_VERSION}`]);
    const json = await runCli(sandbox, ["version", "--json"]);
    expect(JSON.parse(json.out.join("\n"))).toEqual({ name: "tesseract", version: CLI_VERSION, platform: "linux", arch: "x64" });
  });

  it("rejects unknown subcommands of a command", async () => {
    const { code, err } = await runCli(sandbox, ["sandbox", "explode"]);
    expect(code).toBe(64);
    expect(err[0]).toContain("unknown subcommand: explode");
  });

  it("hides the sandbox commands and sync-back flags from help without the sandbox feature", async () => {
    const { code, out } = await runCli({ ...sandbox, env: { ...sandbox.env, TESSERACT_FEATURES: "" } }, []);
    const help = out.join("\n");
    expect(code).toBe(0);
    for (const hidden of ["  sandbox ", "  containers ", "  vm ", "  domains ", "  android ", "  sync ", "--sync-status", "--pull", "--revert", "--device NAME"]) {
      expect(help).not.toContain(hidden);
    }
    expect(help).toContain("  add ");
    expect(help).toContain("  pair ");
    expect(help).not.toMatch(/Docker|Colima/);
  });

  it("lists the sandbox commands with the feature in the settings file", async () => {
    mkdirSync(dirname(sandbox.configFile), { recursive: true });
    writeFileSync(sandbox.configFile, JSON.stringify({ features: "sandbox" }));
    const { out } = await runCli({ ...sandbox, env: { ...sandbox.env, TESSERACT_FEATURES: "" } }, []);
    expect(out.join("\n")).toContain("  containers ");
  });

  it("still runs a hidden command by name", async () => {
    const { code, out } = await runCli({ ...sandbox, env: { ...sandbox.env, TESSERACT_FEATURES: "" } }, ["help", "android"]);
    expect(code).toBe(0);
    expect(out.join("\n")).toContain("tesseract android avd create");
  });
});
