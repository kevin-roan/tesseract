export type DiffLineKind = "add" | "del" | "ctx";

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
  old: number | null;
  new: number | null;
}

export interface DiffHunk {
  header: string;
  lines: DiffLine[];
}

export type DiffFileKind = "added" | "deleted" | "modified" | "renamed";

export interface DiffFile {
  path: string;
  oldPath: string | null;
  kind: DiffFileKind;
  binary: boolean;
  added: number;
  removed: number;
  hunks: DiffHunk[];
}

export interface TextRange {
  start: number;
  end: number;
}

export interface SplitCell {
  kind: DiffLineKind;
  number: number;
  text: string;
  changed: TextRange | null;
}

export type SplitRow =
  | { type: "hunk"; key: string; header: string }
  | { type: "line"; key: string; left: SplitCell | null; right: SplitCell | null };
