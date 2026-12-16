import type { DiffFile, DiffLine, SplitCell, SplitRow, TextRange } from "./types";

/** The span that differs between two paired lines, after trimming their common prefix and suffix. */
export function changedRanges(before: string, after: string): [TextRange | null, TextRange | null] {
  const limit = Math.min(before.length, after.length);
  let prefix = 0;
  while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < limit - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix += 1;
  if (prefix === 0 && suffix === 0) return [null, null];
  const range = (text: string): TextRange | null => {
    const end = text.length - suffix;
    return end > prefix ? { start: prefix, end } : null;
  };
  return [range(before), range(after)];
}

const cell = (line: DiffLine, side: "old" | "new", changed: TextRange | null = null): SplitCell => ({
  kind: line.kind,
  number: line[side] ?? 0,
  text: line.text,
  changed,
});

/** GitHub-style side-by-side rows: removals on the left, additions on the right, paired in order. */
export function splitRows(file: DiffFile): SplitRow[] {
  const rows: SplitRow[] = [];
  file.hunks.forEach((hunk, h) => {
    rows.push({ type: "hunk", key: `h${h}`, header: hunk.header });
    const lines = hunk.lines;
    let index = 0;
    while (index < lines.length) {
      const line = lines[index]!;
      if (line.kind === "ctx") {
        rows.push({ type: "line", key: `h${h}:${index}`, left: cell(line, "old"), right: cell(line, "new") });
        index += 1;
        continue;
      }
      const removed: DiffLine[] = [];
      const added: DiffLine[] = [];
      const start = index;
      while (index < lines.length && lines[index]!.kind === "del") removed.push(lines[index++]!);
      while (index < lines.length && lines[index]!.kind === "add") added.push(lines[index++]!);
      for (let pair = 0; pair < Math.max(removed.length, added.length); pair += 1) {
        const before = removed[pair];
        const after = added[pair];
        const [left, right] = before && after ? changedRanges(before.text, after.text) : [null, null];
        rows.push({
          type: "line",
          key: `h${h}:${start}:${pair}`,
          left: before ? cell(before, "old", left) : null,
          right: after ? cell(after, "new", right) : null,
        });
      }
    }
  });
  return rows;
}

export function fileCode(file: DiffFile): string {
  return { added: "A", deleted: "D", modified: "M", renamed: "R" }[file.kind];
}

export function splitPath(path: string): { directory: string; name: string } {
  const index = path.lastIndexOf("/");
  return index === -1 ? { directory: "", name: path } : { directory: path.slice(0, index), name: path.slice(index + 1) };
}
