import type { DiffFile, DiffHunk, DiffRow } from "../types";

const FILE_HEADER = "diff --git ";
const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

const unquote = (value: string): string => (value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value);
const stripPrefix = (value: string): string => unquote(value).replace(/^[ab]\//, "");

/** Parses `git diff` output into files with hunks; `/dev/null` sides mark added and deleted files. */
export function parsePatch(patch: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: DiffFile | null = null;
  let hunk: DiffHunk | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const raw of patch.split("\n")) {
    if (raw.startsWith(FILE_HEADER)) {
      const match = /^diff --git (".*?"|\S+) (".*"|\S+)$/.exec(raw);
      const path = match ? stripPrefix(match[2] ?? "") : raw.slice(FILE_HEADER.length);
      file = { path, oldPath: null, kind: "modified", binary: false, added: 0, removed: 0, hunks: [] };
      files.push(file);
      hunk = null;
      continue;
    }
    if (!file) continue;
    if (!hunk) {
      if (raw.startsWith("new file mode")) file.kind = "added";
      else if (raw.startsWith("deleted file mode")) file.kind = "deleted";
      else if (raw.startsWith("rename from ")) {
        file.kind = "renamed";
        file.oldPath = raw.slice("rename from ".length);
      } else if (raw.startsWith("rename to ")) file.path = raw.slice("rename to ".length);
      else if (raw.startsWith("Binary files") || raw.startsWith("GIT binary patch")) file.binary = true;
      else if (raw.startsWith("--- ")) {
        const side = unquote(raw.slice(4));
        if (side === "/dev/null") file.kind = "added";
      } else if (raw.startsWith("+++ ")) {
        const side = unquote(raw.slice(4));
        if (side === "/dev/null") file.kind = "deleted";
        else file.path = stripPrefix(side);
      }
    }
    const header = HUNK_HEADER.exec(raw);
    if (header) {
      hunk = { header: raw, lines: [] };
      file.hunks.push(hunk);
      oldLine = Number(header[1]);
      newLine = Number(header[2]);
      continue;
    }
    if (!hunk || raw.length === 0 || raw.startsWith("\\")) continue;
    const marker = raw[0];
    const text = raw.slice(1);
    if (marker === "+") {
      hunk.lines.push({ kind: "add", text, old: null, new: newLine++ });
      file.added += 1;
    } else if (marker === "-") {
      hunk.lines.push({ kind: "del", text, old: oldLine++, new: null });
      file.removed += 1;
    } else if (marker === " ") {
      hunk.lines.push({ kind: "ctx", text, old: oldLine++, new: newLine++ });
    }
  }
  return files;
}

/** Flat rows for a virtualized list; a collapsed file keeps only its header row. */
export function diffRows(files: readonly DiffFile[], collapsed: ReadonlySet<string>): DiffRow[] {
  const rows: DiffRow[] = [];
  for (const file of files) {
    const isCollapsed = collapsed.has(file.path);
    rows.push({ key: `file:${file.path}`, type: "file", file, collapsed: isCollapsed });
    if (isCollapsed) continue;
    if (file.hunks.length === 0) rows.push({ key: `note:${file.path}`, type: "note", text: file.binary ? "Binary file" : "No content changes" });
    file.hunks.forEach((hunk, h) => {
      rows.push({ key: `hunk:${file.path}:${h}`, type: "hunk", header: hunk.header });
      hunk.lines.forEach((line, l) => rows.push({ key: `line:${file.path}:${h}:${l}`, type: "line", line }));
    });
  }
  return rows;
}
