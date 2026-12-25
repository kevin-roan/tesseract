import { describe, expect, test } from "bun:test";
import { followUpTitleInput, parseRunTitle, runTitleArgs } from "../../src/services/run-titles";

const reply = (result: unknown, isError = false) => JSON.stringify({ type: "result", is_error: isError, result });

describe("run titles", () => {
  test("cleans Claude's reply to one short line", () => {
    expect(parseRunTitle(reply("Add right-click context menu"))).toBe("Add right-click context menu");
    expect(parseRunTitle(reply('"Fix the flaky build."\n\nmore'))).toBe("Fix the flaky build");
    expect(parseRunTitle(reply("## Title: **Port the sidebar**"))).toBe("Port the sidebar");
    expect(parseRunTitle(reply("x".repeat(200)))?.length).toBe(80);
  });

  test("no title from errors, blanks or junk", () => {
    expect(parseRunTitle(reply("Nope", true))).toBeNull();
    expect(parseRunTitle(reply("   \n "))).toBeNull();
    expect(parseRunTitle(reply(42))).toBeNull();
    expect(parseRunTitle("not json")).toBeNull();
  });

  test("a follow-up is named from the title, the last turn and the new prompt", () => {
    const input = followUpTitleInput("do this and deploy", { title: "Fix login", prompt: "what is left?", reply: `${"x".repeat(5_000)} push the relay` });
    expect(input).toContain("<current_title>\nFix login\n");
    expect(input).toContain("push the relay\n</last_reply>");
    expect(input).toEndWith("<task>\ndo this and deploy\n</task>");
    expect(input.length).toBeLessThan(2_500);
    expect(followUpTitleInput("go", { title: null, prompt: "hi", reply: null })).toBe("<last_message>\nhi\n</last_message>\n<task>\ngo\n</task>");
  });

  test("the title call has no tools, no transcript and no settings", () => {
    const args = runTitleArgs();
    expect(args).toContain("--no-session-persistence");
    expect(args.slice(args.indexOf("--tools"), args.indexOf("--tools") + 2)).toEqual(["--tools", ""]);
    expect(args.slice(args.indexOf("--setting-sources"), args.indexOf("--setting-sources") + 2)).toEqual(["--setting-sources", ""]);
  });
});
