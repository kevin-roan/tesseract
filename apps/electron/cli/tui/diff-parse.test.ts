import { describe, expect, it } from "vitest";
import { buildSplitRows, buildUnifiedRows, computeIntralineSpans, fileStatusGlyph, parseUnifiedDiff } from "./diff-parse";

const MULTI_FILE_PATCH = [
  "diff --git a/src/app.ts b/src/app.ts",
  "index 1111111..2222222 100644",
  "--- a/src/app.ts",
  "+++ b/src/app.ts",
  "@@ -1,4 +1,5 @@ export function boot()",
  " const name = \"northwind\";",
  "-const port = 3000;",
  "+const port = 4000;",
  " export function start() {",
  "+  return port;",
  " }",
  "diff --git a/src/new-file.ts b/src/new-file.ts",
  "new file mode 100644",
  "index 0000000..3333333",
  "--- /dev/null",
  "+++ b/src/new-file.ts",
  "@@ -0,0 +1,2 @@",
  "+export const created = true;",
  "+export const app = \"retail-app\";",
  "diff --git a/src/old.ts b/src/old.ts",
  "deleted file mode 100644",
  "index 4444444..0000000",
  "--- a/src/old.ts",
  "+++ /dev/null",
  "@@ -1,1 +0,0 @@",
  "-export const removed = true;",
  "diff --git a/src/before.ts b/src/after.ts",
  "similarity index 100%",
  "rename from src/before.ts",
  "rename to src/after.ts",
  "diff --git a/assets/logo.png b/assets/logo.png",
  "index 5555555..6666666 100644",
  "Binary files a/assets/logo.png and b/assets/logo.png differ",
  "diff --git a/dev/null b/notes/todo.md",
  "new file mode 100644",
  "index 0000000..7777777",
  "--- /dev/null",
  "+++ b/notes/todo.md",
  "@@ -0,0 +1,1 @@",
  "+# Todo",
  "\\ No newline at end of file",
  "",
].join("\n");

describe("parseUnifiedDiff", () => {
  it("returns empty stats for blank patches", () => {
    expect(parseUnifiedDiff("")).toEqual({
      files: [],
      stats: { files: 0, additions: 0, deletions: 0 },
      truncated: false,
    });
    expect(parseUnifiedDiff("   \n\r\n")).toEqual({
      files: [],
      stats: { files: 0, additions: 0, deletions: 0 },
      truncated: false,
    });
  });

  it("parses multi-file patches covering modified, added, deleted, renamed, binary, and untracked files", () => {
    const result = parseUnifiedDiff(MULTI_FILE_PATCH);
    expect(result.truncated).toBe(false);
    expect(result.stats).toEqual({ files: 6, additions: 5, deletions: 2 });

    const [modified, added, deleted, renamed, binary, untracked] = result.files;
    expect(modified!.path).toBe("src/app.ts");
    expect(modified!.status).toBe("modified");
    expect(modified!.additions).toBe(2);
    expect(modified!.deletions).toBe(1);
    expect(modified!.hunks[0]!.lines[0]).toMatchObject({ kind: "context", oldLine: 1, newLine: 1 });
    expect(modified!.hunks[0]!.lines[1]).toMatchObject({ kind: "del", oldLine: 2, newLine: null, text: "const port = 3000;" });
    expect(modified!.hunks[0]!.lines[2]).toMatchObject({ kind: "add", oldLine: null, newLine: 2, text: "const port = 4000;" });
    expect(modified!.hunks[0]!.lines[4]).toMatchObject({ kind: "add", oldLine: null, newLine: 4, text: "  return port;" });

    expect(added!.path).toBe("src/new-file.ts");
    expect(added!.status).toBe("added");
    expect(added!.additions).toBe(2);
    expect(added!.deletions).toBe(0);

    expect(deleted!.path).toBe("src/old.ts");
    expect(deleted!.status).toBe("deleted");
    expect(deleted!.additions).toBe(0);
    expect(deleted!.deletions).toBe(1);

    expect(renamed!.oldPath).toBe("src/before.ts");
    expect(renamed!.path).toBe("src/after.ts");
    expect(renamed!.status).toBe("renamed");
    expect(renamed!.hunks).toHaveLength(0);

    expect(binary!.path).toBe("assets/logo.png");
    expect(binary!.status).toBe("binary");
    expect(binary!.binary).toBe(true);

    expect(untracked!.path).toBe("notes/todo.md");
    expect(untracked!.status).toBe("untracked");
    expect(untracked!.hunks[0]!.lines[1]).toEqual({
      kind: "meta",
      oldLine: null,
      newLine: null,
      text: "\\ No newline at end of file",
    });
  });

  it("handles CRLF line endings and GIT binary patch marker", () => {
    const crlf = [
      "diff --git a/data.bin b/data.bin",
      "GIT binary patch",
      "literal 4",
      "diff --git a/readme.md b/readme.md",
      "--- a/readme.md",
      "+++ b/readme.md",
      "@@ -1,1 +1,1 @@",
      "-hello",
      "+world",
      "",
    ].join("\r\n");
    const result = parseUnifiedDiff(crlf);
    expect(result.files).toHaveLength(2);
    expect(result.files[0]).toMatchObject({ path: "data.bin", binary: true, status: "binary" });
    expect(result.files[1]!.hunks[0]!.lines[0]!.text).toBe("hello");
    expect(result.files[1]!.hunks[0]!.lines[1]!.text).toBe("world");
  });

  it("truncates patches exceeding maxLines", () => {
    const result = parseUnifiedDiff(MULTI_FILE_PATCH, 8);
    expect(result.truncated).toBe(true);
    expect(result.files).toHaveLength(1);
    expect(result.files[0]!.path).toBe("src/app.ts");
  });

  it("does not misparse markdown --- or +++ inside active hunks", () => {
    const patch = [
      "diff --git a/doc.md b/doc.md",
      "--- a/doc.md",
      "+++ b/doc.md",
      "@@ -1,2 +1,2 @@",
      "--- old rule",
      "+++ new rule",
    ].join("\n");
    const result = parseUnifiedDiff(patch);
    expect(result.files).toHaveLength(1);
    expect(result.files[0]!.hunks[0]!.lines).toEqual([
      expect.objectContaining({ kind: "del", text: "-- old rule" }),
      expect.objectContaining({ kind: "add", text: "++ new rule" }),
    ]);
  });

  it("computes intraline word spans accurately and skips oversized lines", () => {
    const spans = computeIntralineSpans("const port = 3000;", "const port = 4000;");
    expect(spans).not.toBeNull();
    expect(spans!.oldSpans).toEqual([
      { text: "const port = ", changed: false },
      { text: "3000", changed: true },
      { text: ";", changed: false },
    ]);
    expect(spans!.newSpans).toEqual([
      { text: "const port = ", changed: false },
      { text: "4000", changed: true },
      { text: ";", changed: false },
    ]);

    const parsed = parseUnifiedDiff(MULTI_FILE_PATCH);
    const delLine = parsed.files[0]!.hunks[0]!.lines[1]!;
    const addLine = parsed.files[0]!.hunks[0]!.lines[2]!;
    expect(delLine.spans?.some((s) => s.changed && s.text === "3000")).toBe(true);
    expect(addLine.spans?.some((s) => s.changed && s.text === "4000")).toBe(true);

    const huge = "x".repeat(700);
    expect(computeIntralineSpans(huge, `${huge}y`)).toBeNull();
  });

  it("aligns split rows and pads shorter sides with null", () => {
    const patch = [
      "diff --git a/sample.ts b/sample.ts",
      "--- a/sample.ts",
      "+++ b/sample.ts",
      "@@ -1,4 +1,5 @@",
      " keep",
      "-a",
      "-b",
      "+x",
      "+y",
      "+z",
      " end",
    ].join("\n");
    const { files } = parseUnifiedDiff(patch);
    const split = buildSplitRows(files[0]!);
    expect(split).toHaveLength(6);
    expect(split[0]!.hunkHeader).toBe("@@ -1,4 +1,5 @@");
    expect(split[1]!.left?.text).toBe("keep");
    expect(split[1]!.right?.text).toBe("keep");
    expect(split[2]!.left?.text).toBe("a");
    expect(split[2]!.right?.text).toBe("x");
    expect(split[3]!.left?.text).toBe("b");
    expect(split[3]!.right?.text).toBe("y");
    expect(split[4]!.left).toBeNull();
    expect(split[4]!.right?.text).toBe("z");
    expect(split[5]!.left?.text).toBe("end");
    expect(split[5]!.right?.text).toBe("end");

    const unified = buildUnifiedRows(files[0]!);
    expect(unified).toHaveLength(8);
    expect(unified[0]!.hunkHeader).toBe("@@ -1,4 +1,5 @@");
  });

  it("keeps no-newline meta aligned when pairing del and add blocks", () => {
    const patch = [
      "diff --git a/a.txt b/a.txt",
      "--- a/a.txt",
      "+++ b/a.txt",
      "@@ -1,1 +1,1 @@",
      "-old",
      "\\ No newline at end of file",
      "+new",
      "\\ No newline at end of file",
    ].join("\n");
    const { files } = parseUnifiedDiff(patch);
    const split = buildSplitRows(files[0]!);
    expect(split).toHaveLength(3);
    expect(split[1]!.left?.text).toBe("old");
    expect(split[1]!.right?.text).toBe("new");
    expect(split[1]!.left?.spans).toEqual([{ text: "old", changed: true }]);
    expect(split[1]!.right?.spans).toEqual([{ text: "new", changed: true }]);
    expect(split[2]!.left?.kind).toBe("meta");
    expect(split[2]!.right?.kind).toBe("meta");
  });

  it("maps every file status to its single-character glyph", () => {
    expect(fileStatusGlyph("modified")).toBe("M");
    expect(fileStatusGlyph("added")).toBe("A");
    expect(fileStatusGlyph("deleted")).toBe("D");
    expect(fileStatusGlyph("renamed")).toBe("R");
    expect(fileStatusGlyph("binary")).toBe("B");
    expect(fileStatusGlyph("untracked")).toBe("?");
  });
});
