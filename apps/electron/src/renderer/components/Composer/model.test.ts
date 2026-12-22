import { describe, expect, it } from "vitest";
import { canSubmitComposer, clampHeight, commandHint, fileHint, hintToken, insertHint, isSubmitKey, matchSkills, matchSlashCommands, middleEllipsis, slashQuery, wrapIndex } from "./model";

describe("canSubmitComposer", () => {
  it("needs text or attachments", () => {
    expect(canSubmitComposer({ text: "  " })).toBe(false);
    expect(canSubmitComposer({ text: "hi" })).toBe(true);
    expect(canSubmitComposer({ text: "", hasAttachments: true })).toBe(true);
  });

  it("is blocked by busy, locked and pending attachments", () => {
    expect(canSubmitComposer({ text: "hi", busy: true })).toBe(false);
    expect(canSubmitComposer({ text: "hi", locked: true })).toBe(false);
    expect(canSubmitComposer({ text: "hi", hasAttachments: true, attachmentsBlocked: true })).toBe(false);
  });
});

describe("isSubmitKey", () => {
  it("submits on Enter and Ctrl+Enter but not Shift+Enter or IME", () => {
    expect(isSubmitKey({ key: "Enter", shiftKey: false })).toBe(true);
    expect(isSubmitKey({ key: "Enter", shiftKey: true })).toBe(false);
    expect(isSubmitKey({ key: "Enter", shiftKey: false, isComposing: true })).toBe(false);
    expect(isSubmitKey({ key: "Enter", shiftKey: false, keyCode: 229 })).toBe(false);
    expect(isSubmitKey({ key: "a", shiftKey: false })).toBe(false);
  });
});

describe("slash commands", () => {
  const commands = [{ command: "review" }, { command: "/run" }, { command: "test" }];

  it("only matches a single leading slash token", () => {
    expect(slashQuery("/re")).toBe("re");
    expect(slashQuery("/re view")).toBeNull();
    expect(slashQuery("hello /re")).toBeNull();
  });

  it("filters by prefix and limits", () => {
    expect(matchSlashCommands("/r", commands, 8).map((c) => c.command)).toEqual(["review", "/run"]);
    expect(matchSlashCommands("/", commands, 2)).toHaveLength(2);
    expect(matchSlashCommands("r", commands, 8)).toEqual([]);
  });

  it("inserts with one leading slash", () => {
    expect(commandHint({ command: "/run" }).insert).toBe("/run");
    expect(commandHint({ command: "test" }).insert).toBe("/test");
  });
});

describe("hint tokens", () => {
  it("finds the token before the caret anywhere in the text", () => {
    expect(hintToken("@", 1)).toEqual({ kind: "file", query: "", start: 0, end: 1 });
    expect(hintToken("fix @src/a now", 10)).toEqual({ kind: "file", query: "src/a", start: 4, end: 10 });
    expect(hintToken("then $dep", 9)).toEqual({ kind: "skill", query: "dep", start: 5, end: 9 });
  });

  it("ignores emails, prices, finished tokens and a caret inside a word", () => {
    expect(hintToken("me@host", 7)).toBeNull();
    expect(hintToken("costs $5", 8)).toBeNull();
    expect(hintToken("@a.ts ", 6)).toBeNull();
    expect(hintToken("@abc", 2)).toBeNull();
  });

  it("offers only skills, prefix matches first", () => {
    const commands = [{ command: "/my-deploy", skill: true }, { command: "/deploy", skill: true }, { command: "/deps" }];
    expect(matchSkills("dep", commands, 8).map((entry) => entry.command)).toEqual(["/deploy", "/my-deploy"]);
  });

  it("quotes paths with spaces", () => {
    expect(fileHint("docs/a b.md")).toMatchObject({ label: "a b.md", description: "docs", insert: '@"docs/a b.md"' });
    expect(fileHint("a.ts").insert).toBe("@a.ts");
  });

  it("replaces the token and keeps the rest of the text", () => {
    expect(insertHint("fix @a now", { start: 4, end: 6 }, "@src/a.ts")).toEqual({ text: "fix @src/a.ts now", caret: 14 });
  });
});

describe("helpers", () => {
  it("clamps heights", () => {
    expect(clampHeight(10, 24, 200)).toBe(24);
    expect(clampHeight(500, 24, 200)).toBe(200);
    expect(clampHeight(80, 24, 200)).toBe(80);
  });

  it("wraps indices", () => {
    expect(wrapIndex(-1, 3)).toBe(2);
    expect(wrapIndex(3, 3)).toBe(0);
    expect(wrapIndex(1, 0)).toBe(0);
  });

  it("ellipsizes in the middle", () => {
    expect(middleEllipsis("short.txt", 22)).toBe("short.txt");
    const result = middleEllipsis("crash-report-2026-10-07.log", 22);
    expect(Array.from(result)).toHaveLength(22);
    expect(result.startsWith("crash-repor")).toBe(true);
    expect(result.endsWith("0-07.log")).toBe(true);
  });
});
