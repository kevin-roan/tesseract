import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildCliLaunchOptions } from "./cli";
import { runCli, tempSandbox, testContext, type Sandbox } from "../testing";

let sandbox: Sandbox;

beforeEach(() => {
  sandbox = tempSandbox();
});

afterEach(() => sandbox.cleanup());

describe("tesseract --cli / cli", () => {
  it("lists --cli and cli in help output", async () => {
    const { code, out } = await runCli(sandbox, []);
    const help = out.join("\n");
    expect(code).toBe(0);
    expect(help).toContain("  cli ");
    expect(help).toContain("--cli");
  });

  it("shows help for both --cli and cli", async () => {
    const bySub = await runCli(sandbox, ["cli", "--help"]);
    const byFlag = await runCli(sandbox, ["--cli", "--help"]);
    expect(bySub.code).toBe(0);
    expect(byFlag.code).toBe(0);
    expect(bySub.out).toEqual(byFlag.out);
    expect(bySub.out.join("\n")).toContain("tesseract --cli");
  });

  it("parses launch options cleanly", () => {
    const ctx = testContext(sandbox, {
      args: ["/home/me/northwind"],
      flags: new Set(["pick", "diff", "no-alt-screen"]),
      values: new Map([
        ["project", "northwind"],
        ["session", "ses_123"],
        ["device", "workstation"],
        ["provider", "claude"],
        ["model", "opus"],
        ["effort", "high"],
        ["mode", "acceptEdits"],
        ["theme", "everforest-dark"],
      ]),
    });
    expect(buildCliLaunchOptions(ctx)).toEqual({
      path: "/home/me/northwind",
      project: "northwind",
      session: "ses_123",
      device: "workstation",
      provider: "claude",
      model: "opus",
      effort: "high",
      mode: "acceptEdits",
      theme: "everforest-dark",
      pick: true,
      openDiff: true,
      altScreen: false,
    });
  });

  it("rejects invalid mode, multiple paths, and --cli on other subcommands", async () => {
    const badMode = testContext(sandbox, { values: new Map([["mode", "bogus"]]) });
    expect(() => buildCliLaunchOptions(badMode)).toThrow(/invalid value for --mode/);
    const emptyMode = testContext(sandbox, { values: new Map([["mode", ""]]) });
    expect(() => buildCliLaunchOptions(emptyMode)).toThrow(/invalid value for --mode/);
    const twoPaths = testContext(sandbox, { args: ["/home/me/a", "/home/me/b"] });
    expect(() => buildCliLaunchOptions(twoPaths)).toThrow(/at most one folder path/);
    const flagAndPositional = testContext(sandbox, { args: ["/home/me/b"], values: new Map([["path", "/home/me/a"]]) });
    expect(() => buildCliLaunchOptions(flagAndPositional)).toThrow(/at most one folder path/);
    expect((await runCli(sandbox, ["status", "--cli"])).code).toBe(64);
    expect((await runCli(sandbox, ["help", "--cli"])).code).toBe(0);
  });
});
