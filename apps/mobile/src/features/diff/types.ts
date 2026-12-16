export type DiffLineKind = "add" | "del" | "ctx";

export type DiffLine = { kind: DiffLineKind; text: string; old: number | null; new: number | null };

export type DiffHunk = { header: string; lines: DiffLine[] };

export type DiffFileKind = "added" | "deleted" | "modified" | "renamed";

export type DiffFile = {
  path: string;
  oldPath: string | null;
  kind: DiffFileKind;
  binary: boolean;
  added: number;
  removed: number;
  hunks: DiffHunk[];
};

export type DiffRow =
  | { key: string; type: "file"; file: DiffFile; collapsed: boolean }
  | { key: string; type: "note"; text: string }
  | { key: string; type: "hunk"; header: string }
  | { key: string; type: "line"; line: DiffLine };
