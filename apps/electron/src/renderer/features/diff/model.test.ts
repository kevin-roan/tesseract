import { describe, expect, it } from "vitest";
import { parsePatch } from "./parse-patch";
import { changedRanges, splitRows } from "./split";

const PATCH = [
  "diff --git a/src/app.ts b/src/app.ts",
  "index 1111111..2222222 100644",
  "--- a/src/app.ts",
  "+++ b/src/app.ts",
  "@@ -1,4 +1,5 @@",
  " const a = 1;",
  "-const b = collapsed;",
  "+const b = !docked;",
  "+const c = 3;",
  " export {};",
  "-const gone = 0;",
  "diff --git a/new.txt b/new.txt",
  "new file mode 100644",
  "--- /dev/null",
  "+++ b/new.txt",
  "@@ -0,0 +1 @@",
  "+hello",
  "",
].join("\n");

describe("parsePatch", () => {
  it("reads files, kinds and line numbers", () => {
    const files = parsePatch(PATCH);
    expect(files.map((file) => [file.path, file.kind, file.added, file.removed])).toEqual([
      ["src/app.ts", "modified", 2, 2],
      ["new.txt", "added", 1, 0],
    ]);
    expect(files[0]!.hunks[0]!.lines[2]).toEqual({ kind: "add", text: "const b = !docked;", old: null, new: 2 });
  });
});

describe("splitRows", () => {
  it("pairs removals with additions side by side", () => {
    const rows = splitRows(parsePatch(PATCH)[0]!);
    const lines = rows.flatMap((row) => (row.type === "line" ? [[row.left?.number ?? null, row.left?.kind ?? null, row.right?.number ?? null, row.right?.kind ?? null]] : []));
    expect(rows[0]).toMatchObject({ type: "hunk" });
    expect(lines).toEqual([
      [1, "ctx", 1, "ctx"],
      [2, "del", 2, "add"],
      [null, null, 3, "add"],
      [3, "ctx", 4, "ctx"],
      [4, "del", null, null],
    ]);
  });

  it("marks the changed span of paired lines", () => {
    expect(changedRanges("const b = collapsed;", "const b = !docked;")).toEqual([
      { start: 10, end: 17 },
      { start: 10, end: 15 },
    ]);
    expect(changedRanges("abc", "xyz")).toEqual([null, null]);
    expect(changedRanges("foo()", "foo(x)")).toEqual([null, { start: 4, end: 5 }]);
  });
});
