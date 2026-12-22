export type VimMode = "insert" | "normal" | "visual" | "visual-line" | "replace";

export interface VimRegister {
  text: string;
  linewise: boolean;
}

export interface VimSnapshot {
  text: string;
  cursor: number;
}

export interface VimUndoStep {
  before: VimSnapshot;
  after: string;
}

export interface VimKeyArgument {
  name: string;
  char?: string;
}

export type VimTarget = { kind: "motion"; motion: VimKeyArgument } | { kind: "object"; object: string; around: boolean } | { kind: "line" };

export type VimOperator = "d" | "c" | "y" | ">" | "<" | "gu" | "gU" | "g~";

export type VimCommand =
  | { kind: "motion"; motion: VimKeyArgument }
  | { kind: "object"; object: string; around: boolean }
  | { kind: "operator"; operator: VimOperator; target: VimTarget }
  | { kind: "surround-add"; target: VimTarget; char: string }
  | { kind: "surround-delete"; char: string }
  | { kind: "surround-change"; from: string; to: string }
  | { kind: "action"; name: string; char?: string };

export interface VimInvocation {
  command: VimCommand;
  count: number | null;
  register: string | null;
}

/** Size of a visual selection, so `.` can act on the same amount of text elsewhere. */
export interface VimSelectionShape {
  linewise: boolean;
  lines: number;
  columns: number;
}

export interface VimInsertion {
  deleteBefore: number;
  text: string;
}

export interface VimChange extends VimInvocation {
  shape: VimSelectionShape | null;
  insertion: VimInsertion | null;
}

export interface VimFind {
  char: string;
  forward: boolean;
  till: boolean;
}

export interface VimInsertSession {
  start: VimSnapshot;
  undo: VimSnapshot;
  repeat: number;
  opensLine: boolean;
  recorded: boolean;
}

/** What every field shares, like one Vim instance with many buffers. */
export interface VimShared {
  register: VimRegister | null;
  named: Readonly<Record<string, VimRegister>>;
  lastChange: VimChange | null;
  lastFind: VimFind | null;
}

export interface VimState extends VimShared {
  text: string;
  cursor: number;
  anchor: number;
  mode: VimMode;
  /** Column that `j` and `k` try to keep. */
  column: number;
  keys: readonly string[];
  multiline: boolean;
  insert: VimInsertSession | null;
  insertedAt: number | null;
  lastSelection: { anchor: number; cursor: number; mode: VimMode } | null;
  undo: readonly VimUndoStep[];
  redo: readonly VimUndoStep[];
}

export interface VimKeyResult {
  state: VimState;
  handled: boolean;
  /** Text the command yanked, for the system clipboard. */
  yanked: string | null;
  /** Lines that `j`/`k` moved in a single-line field, for the list it controls. */
  vertical: number;
}
