import { diffRows, parsePatch } from "@/features/diff/utils/parse-patch";

const PATCH = `diff --git a/src/a.ts b/src/a.ts
index 111..222 100644
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,3 +1,3 @@
 one
-two
+three
 four
diff --git a/new.txt b/new.txt
new file mode 100644
--- /dev/null
+++ b/new.txt
@@ -0,0 +1,2 @@
+x
+y
diff --git a/img.png b/img.png
index 1..2 100644
Binary files a/img.png and b/img.png differ
`;

describe("parsePatch", () => {
  const files = parsePatch(PATCH);

  test("splits files and counts lines", () => {
    expect(files.map((f) => [f.path, f.kind, f.added, f.removed])).toEqual([
      ["src/a.ts", "modified", 1, 1],
      ["new.txt", "added", 2, 0],
      ["img.png", "modified", 0, 0],
    ]);
    expect(files[2]?.binary).toBe(true);
  });

  test("numbers lines on both sides", () => {
    expect(files[0]?.hunks[0]?.lines).toEqual([
      { kind: "ctx", text: "one", old: 1, new: 1 },
      { kind: "del", text: "two", old: 2, new: null },
      { kind: "add", text: "three", old: null, new: 2 },
      { kind: "ctx", text: "four", old: 3, new: 3 },
    ]);
  });

  test("collapsed files keep only their header", () => {
    const rows = diffRows(files, new Set(["src/a.ts"]));
    expect(rows.filter((r) => r.key.endsWith("src/a.ts"))).toHaveLength(1);
    expect(rows.some((r) => r.type === "note")).toBe(true);
  });
});
