import { VIM_SHIFT_WIDTH, VIM_UNDO_LIMIT } from "../constants";
import type { VimCommand, VimInvocation, VimKeyResult, VimMode, VimOperator, VimRegister, VimSelectionShape, VimShared, VimSnapshot, VimState, VimTarget } from "../types";
import { findTarget, type MotionResult, runMotion } from "./motions";
import { selectObject } from "./objects";
import { parseKeys } from "./parser";
import { deleteLines, joinLines, operatorSpan, selectionSpan, shiftLines, type Span } from "./ranges";
import { addSurround, addSurroundLines, changeSurround, deleteSurround, delimiters, findSurround } from "./surround";
import { atColumn, atLineEnd, clampToLine, columnOf, countLines, firstNonBlank, lineEnd, lineStart, moveLines, nextChar, previousChar, swapCase } from "./text";

const BLACK_HOLE = "_";
const CLIPBOARD_REGISTERS = '"+*';
const YANK_REGISTER = "0";
const VERTICAL_MOTIONS = ["j", "k"];
const UNREPEATABLE_ACTIONS = ["u", "Ctrl+r", ".", "v", "V", "gv", "Ctrl+a", "gi"];

const CASES: Readonly<Record<string, (text: string) => string>> = {
  gu: (text) => text.toLowerCase(),
  gU: (text) => text.toUpperCase(),
  "g~": swapCase,
  u: (text) => text.toLowerCase(),
  U: (text) => text.toUpperCase(),
  "~": swapCase,
};

export const EMPTY_SHARED: VimShared = { register: null, named: {}, lastChange: null, lastFind: null };

export function createVimState(text: string, cursor: number, options: { multiline: boolean; mode?: VimMode; shared?: VimShared }): VimState {
  const { mode = "insert", multiline, shared = EMPTY_SHARED } = options;
  const start = { text, cursor };
  return {
    ...shared,
    text,
    cursor: mode === "insert" ? cursor : clampToLine(text, cursor),
    anchor: cursor,
    mode,
    column: columnOf(text, cursor),
    keys: [],
    multiline,
    insert: mode === "insert" ? { start, undo: start, repeat: 1, opensLine: false, recorded: false } : null,
    insertedAt: null,
    lastSelection: null,
    undo: [],
    redo: [],
  };
}

export const isVisual = (mode: VimMode): boolean => mode === "visual" || mode === "visual-line";

/** One command being applied to a draft of the state. */
class Run {
  yanked: string | null = null;
  vertical = 0;
  failed = false;

  constructor(readonly state: VimState) {}

  private fail(): void {
    this.failed = true;
  }

  private place(cursor: number, column?: number): void {
    const { state } = this;
    state.cursor = isVisual(state.mode) ? cursor : clampToLine(state.text, cursor);
    state.column = column ?? columnOf(state.text, state.cursor);
  }

  private placeOnLine(line: number): void {
    this.place(atColumn(this.state.text, line, this.state.column, false), this.state.column);
  }

  private replace(from: number, to: number, text: string): void {
    this.state.text = this.state.text.slice(0, from) + text + this.state.text.slice(to);
  }

  private store(register: VimRegister, name: string | null, yank: boolean): void {
    const { state } = this;
    if (name === BLACK_HOLE) return;
    if (name && !CLIPBOARD_REGISTERS.includes(name)) state.named = { ...state.named, [name.toLowerCase()]: register };
    else if (yank) state.named = { ...state.named, [YANK_REGISTER]: register };
    state.register = register;
    if (yank) this.yanked = register.linewise ? `${register.text}\n` : register.text;
  }

  private read(name: string | null): VimRegister | null {
    return name && !CLIPBOARD_REGISTERS.includes(name) ? (this.state.named[name.toLowerCase()] ?? null) : this.state.register;
  }

  private setMode(mode: VimMode): void {
    const { state } = this;
    if (isVisual(state.mode) && !isVisual(mode)) state.lastSelection = { anchor: state.anchor, cursor: state.cursor, mode: state.mode };
    state.mode = mode;
  }

  private startInsert(at: number, { repeat = 1, opensLine = false, mode = "insert" as VimMode } = {}): void {
    const { state } = this;
    this.setMode(mode);
    state.cursor = at;
    const start = { text: state.text, cursor: at };
    state.insert = { start, undo: start, repeat, opensLine, recorded: true };
  }

  private motion(motion: { name: string; char?: string }, count: number | null, operator: VimOperator | null): MotionResult | null {
    const { state } = this;
    const result = runMotion(motion, {
      text: state.text,
      at: state.cursor,
      count,
      column: state.column,
      visual: isVisual(state.mode),
      operator: operator !== null,
      change: operator === "c",
      lastFind: state.lastFind,
    });
    state.lastFind = findTarget(motion) ?? state.lastFind;
    return result;
  }

  /** The span of an operator's target, and where the cursor starts it. */
  private target(target: VimTarget, count: number | null, operator: VimOperator | null): { span: Span; start: number } | null {
    const { text, cursor } = this.state;
    if (target.kind === "line") {
      const last = count !== null && count > 1 ? moveLines(text, cursor, count - 1) : cursor;
      const start = operator && operator in CASES && last === cursor ? Math.min(cursor, firstNonBlank(text, cursor)) : cursor;
      return last === null ? null : { span: operatorSpan(text, cursor, last, "linewise", operator), start };
    }
    if (target.kind === "object") {
      const found = selectObject(target.object, target.around, { text, at: cursor, anchor: null, count: count ?? 1 });
      return found && { span: operatorSpan(text, found.start, found.end, found.span, operator), start: found.start };
    }
    const result = this.motion(target.motion, count, operator ?? "y");
    if (!result) return null;
    if (result.column !== undefined) this.state.column = result.column;
    const start = Math.min(cursor, result.at);
    return { span: operatorSpan(text, start, Math.max(cursor, result.at), result.span, operator), start };
  }

  private operate(operator: VimOperator, span: Span, start: number, register: string | null, steps = 1): void {
    const { state } = this;
    const { from, to, linewise } = span;
    const covered = state.text.slice(from, to);
    switch (operator) {
      case "y":
        if (linewise || covered !== "") this.store({ text: covered, linewise }, register, true);
        this.place(start);
        return;
      case "d": {
        if (covered === "" && (!linewise || state.text === "")) return;
        this.store({ text: covered, linewise }, register, false);
        if (linewise) {
          const deleted = deleteLines(state.text, span);
          state.text = deleted.text;
          this.placeOnLine(deleted.line);
        } else {
          this.replace(from, to, "");
          this.place(from);
        }
        return;
      }
      case "c":
        if (linewise || covered !== "") this.store({ text: covered, linewise }, register, false);
        this.replace(from, to, "");
        this.startInsert(from);
        return;
      case ">":
      case "<": {
        const line = lineStart(state.text, from);
        state.text = shiftLines(state.text, { from: line, to: lineEnd(state.text, to), linewise: true }, operator === ">" ? steps : -steps, VIM_SHIFT_WIDTH);
        this.placeOnLine(line);
        return;
      }
      default:
        this.replace(from, to, CASES[operator]!(covered));
        this.place(start);
    }
  }

  private put(register: VimRegister, before: boolean, count: number): void {
    const { state } = this;
    const { text, cursor } = state;
    const single = !state.multiline;
    if (register.linewise && !single) {
      const block = Array.from({ length: count }, () => register.text).join("\n");
      const at = before ? lineStart(text, cursor) : lineEnd(text, cursor);
      this.replace(at, at, before ? `${block}\n` : `\n${block}`);
      this.place(firstNonBlank(state.text, before ? at : at + 1));
      return;
    }
    const at = before || atLineEnd(text, cursor) ? cursor : nextChar(text, cursor);
    const inserted = (single ? register.text.replace(/\n/g, " ") : register.text).repeat(count);
    this.replace(at, at, inserted);
    this.place(inserted.includes("\n") || inserted === "" ? at : previousChar(state.text, at + inserted.length));
  }

  private putOverSelection(register: VimRegister, count: number, keepRegister: boolean, name: string | null): void {
    const { state } = this;
    const linewise = state.mode === "visual-line";
    const span = this.selection();
    const covered = state.text.slice(span.from, span.to);
    this.setMode("normal");
    const flat = state.multiline ? register.text : register.text.replace(/\n/g, " ");
    const block = Array.from({ length: count }, () => flat).join(state.multiline && (linewise || register.linewise) ? "\n" : "");
    if (!keepRegister) this.store({ text: covered, linewise }, name === BLACK_HOLE ? name : null, false);
    if (linewise || (register.linewise && state.multiline)) {
      this.replace(span.from, span.to, linewise ? block : `\n${block}\n`);
      this.place(firstNonBlank(state.text, linewise ? span.from : span.from + 1));
      return;
    }
    this.replace(span.from, span.to, block);
    this.place(block.includes("\n") || block === "" ? span.from : previousChar(state.text, span.from + block.length));
  }

  private selection(): Span {
    const { text, anchor, cursor, mode } = this.state;
    return selectionSpan(text, anchor, cursor, mode === "visual-line");
  }

  private selectedLines(): Span {
    const { text, anchor, cursor } = this.state;
    return selectionSpan(text, anchor, cursor, true);
  }

  private join(span: Span, spaced: boolean): void {
    const joined = joinLines(this.state.text, span, spaced);
    this.state.text = joined.text;
    this.place(joined.cursor);
  }

  private lines(count: number): Span | null {
    const { text, cursor } = this.state;
    const last = moveLines(text, cursor, count - 1);
    return last === null ? null : { from: lineStart(text, cursor), to: lineEnd(text, last), linewise: true };
  }

  private replaceChars(char: string, count: number): void {
    const { state } = this;
    let to = state.cursor;
    for (let left = count; left > 0; left -= 1) {
      if (atLineEnd(state.text, to)) return this.fail();
      to = nextChar(state.text, to);
    }
    const at = state.cursor;
    if (char === "\n") {
      if (!state.multiline) return this.fail();
      this.replace(at, to, char);
      this.place(at + 1);
      return;
    }
    this.replace(at, to, char.repeat(count));
    this.place(at + char.length * (count - 1));
  }

  private toggleChars(count: number): void {
    const { state } = this;
    let to = state.cursor;
    for (let left = count; left > 0 && !atLineEnd(state.text, to); left -= 1) to = nextChar(state.text, to);
    if (to === state.cursor) return this.fail();
    const toggled = swapCase(state.text.slice(state.cursor, to));
    const end = state.cursor + toggled.length;
    this.replace(state.cursor, to, toggled);
    this.place(end);
  }

  private openLine(above: boolean, count: number): void {
    const { state } = this;
    if (!state.multiline) return this.fail();
    const at = above ? lineStart(state.text, state.cursor) : lineEnd(state.text, state.cursor);
    this.replace(at, at, "\n");
    this.startInsert(above ? at : at + 1, { repeat: count, opensLine: true });
  }

  private selectAll(): void {
    const { state } = this;
    state.mode = "visual-line";
    state.anchor = 0;
    this.place(lineStart(state.text, state.text.length));
  }

  private travel(count: number, back: boolean): void {
    const { state } = this;
    for (let left = count; left > 0; left -= 1) {
      const steps = back ? state.undo : state.redo;
      const step = steps[steps.length - 1];
      if (!step) return left === count ? this.fail() : undefined;
      const from = state.text;
      state.text = back ? step.before.text : step.after;
      state.undo = back ? state.undo.slice(0, -1) : [...state.undo, step];
      state.redo = back ? [...state.redo, step] : state.redo.slice(0, -1);
      this.placeAfterTravel(from, step.before);
    }
  }

  private placeAfterTravel(from: string, saved: VimSnapshot): void {
    const { state } = this;
    let changed = 0;
    while (changed < from.length && changed < state.text.length && from[changed] === state.text[changed]) changed += 1;
    const lineAt = (at: number) => countLines(state.text.slice(0, at));
    const savedLine = countLines(saved.text.slice(0, saved.cursor));
    const changedLine = lineAt(changed);
    if (savedLine === changedLine || savedLine + 1 === changedLine) {
      const line = moveLines(state.text, 0, savedLine - 1) ?? 0;
      this.place(atColumn(state.text, line, columnOf(saved.text, saved.cursor), false));
    } else this.placeOnLine(lineStart(state.text, changed));
  }

  private repeat(count: number | null): void {
    const change = this.state.lastChange;
    if (!change) return this.fail();
    const invocation = { ...change, count: count ?? change.count };
    if (change.shape) this.selectShape(change.shape);
    this.execute(invocation);
    if (this.failed) return;
    this.state.lastChange = { ...change, count: invocation.count };
    const { insert } = this.state;
    if (!insert) return;
    const { deleteBefore = 0, text = "" } = change.insertion ?? {};
    const at = this.state.cursor;
    if (this.state.mode === "replace") {
      for (const char of text) overwrite(this.state, char);
    } else {
      const from = Math.max(0, at - deleteBefore);
      this.replace(from, at, text);
      this.state.cursor = from + text.length;
    }
    finishInsert(this.state);
  }

  private selectShape({ linewise, lines, columns }: VimSelectionShape): void {
    const { state } = this;
    state.anchor = state.cursor;
    state.mode = linewise ? "visual-line" : "visual";
    const line = lines > 1 ? (moveLines(state.text, state.cursor, lines - 1) ?? state.cursor) : state.cursor;
    const column = lines > 1 ? columns - 1 : columnOf(state.text, state.cursor) + columns - 1;
    state.cursor = linewise ? line : atColumn(state.text, line, column, columns === Infinity);
  }

  private surroundAdd(target: VimTarget, char: string, count: number | null): void {
    const { state } = this;
    const found = this.target(target, count, null);
    if (!found || (!found.span.linewise && found.span.from === found.span.to)) return this.fail();
    const added = addSurround(state.text, found.span.from, found.span.to, char);
    state.text = added.text;
    this.place(added.cursor);
  }

  private surroundChange(from: string, replacement: { before: string; after: string } | null): void {
    const { state } = this;
    const found = findSurround(state.text, state.cursor, from);
    if (!found) return this.fail();
    state.text = replacement ? changeSurround(state.text, found, replacement.before, replacement.after) : deleteSurround(state.text, found);
    this.place(found.open.from);
  }

  execute({ command, count, register }: VimInvocation): void {
    switch (command.kind) {
      case "motion": {
        const { state } = this;
        if (!state.multiline && VERTICAL_MOTIONS.includes(command.motion.name) && state.mode === "normal") {
          this.vertical = (count ?? 1) * (command.motion.name === "j" ? 1 : -1);
          return;
        }
        const result = this.motion(command.motion, count, null);
        if (!result) return this.fail();
        this.place(result.at, result.column);
        return;
      }
      case "object":
        this.extendToObject(command.object, command.around, count ?? 1);
        return;
      case "operator": {
        const found = this.target(command.target, count, command.operator);
        if (!found) return this.fail();
        this.operate(command.operator, found.span, found.start, register);
        return;
      }
      case "surround-add":
        this.surroundAdd(command.target, command.char, count);
        return;
      case "surround-delete":
        this.surroundChange(command.char, null);
        return;
      case "surround-change":
        this.surroundChange(command.from, delimiters(command.to));
        return;
      case "action":
        if (isVisual(this.state.mode)) this.visualAction(command.name, command.char ?? "", count, register);
        else this.normalAction(command.name, command.char ?? "", count, register);
    }
  }

  private extendToObject(object: string, around: boolean, count: number): void {
    const { state } = this;
    const found = selectObject(object, around, { text: state.text, at: state.cursor, anchor: state.anchor, count });
    if (!found) return this.fail();
    if (found.span === "exclusive" && found.end <= found.start) return this.fail();
    state.mode = found.span === "linewise" ? "visual-line" : "visual";
    state.anchor = found.start;
    this.place(found.span === "exclusive" ? previousChar(state.text, found.end) : found.end);
  }

  private operateOn(operator: VimOperator, motion: string, count: number | null, register: string | null): void {
    this.execute({ command: { kind: "operator", operator, target: motion === "" ? { kind: "line" } : { kind: "motion", motion: { name: motion } } }, count, register });
  }

  private normalAction(name: string, char: string, count: number | null, register: string | null): void {
    const { state } = this;
    const { text, cursor } = state;
    const times = count ?? 1;
    switch (name) {
      case "x":
      case "Delete":
        return this.operateOn("d", "l", count, register ?? BLACK_HOLE);
      case "X":
        return this.operateOn("d", "h", count, register);
      case "D":
        return this.operateOn("d", "$", count, register);
      case "C":
        return this.operateOn("c", "$", count, register);
      case "Y":
        return this.operateOn("y", "$", count, register);
      case "s":
        return this.operateOn("c", "l", count, register);
      case "S":
        return this.operateOn("c", "", count, register);
      case "J":
      case "gJ": {
        const span = this.lines(Math.max(2, times));
        return span ? this.join(span, name === "J") : this.fail();
      }
      case "~":
        return this.toggleChars(times);
      case "r":
        return this.replaceChars(char, times);
      case "p":
      case "P": {
        const source = this.read(register);
        return source ? this.put(source, name === "P", times) : this.fail();
      }
      case "i":
        return this.startInsert(cursor, { repeat: times });
      case "a":
        return this.startInsert(atLineEnd(text, cursor) ? cursor : nextChar(text, cursor), { repeat: times });
      case "I":
        return this.startInsert(firstNonBlank(text, cursor), { repeat: times });
      case "A":
        return this.startInsert(lineEnd(text, cursor), { repeat: times });
      case "gi":
        return this.startInsert(Math.min(state.insertedAt ?? cursor, text.length), { repeat: times });
      case "R":
        return this.startInsert(cursor, { repeat: times, mode: "replace" });
      case "o":
      case "O":
        return this.openLine(name === "O", times);
      case "u":
        return this.travel(times, true);
      case "Ctrl+r":
        return this.travel(times, false);
      case ".":
        return this.repeat(count);
      case "v":
      case "V":
        state.mode = name === "v" ? "visual" : "visual-line";
        state.anchor = cursor;
        return;
      case "gv": {
        const last = state.lastSelection;
        if (!last) return this.fail();
        state.mode = last.mode;
        state.anchor = Math.min(last.anchor, text.length);
        return this.place(Math.min(last.cursor, text.length));
      }
      case "Ctrl+a":
        return this.selectAll();
    }
  }

  private visualOperator(operator: VimOperator, register: string | null, span = this.selection(), steps = 1): void {
    const start = Math.min(this.state.anchor, this.state.cursor);
    this.setMode("normal");
    this.operate(operator, span, span.linewise ? span.from : start, register, steps);
  }

  private visualAction(name: string, char: string, count: number | null, register: string | null): void {
    const { state } = this;
    const { text, anchor, cursor } = state;
    const linewise = state.mode === "visual-line";
    const times = count ?? 1;
    switch (name) {
      case "d":
      case "x":
      case "Delete":
        return this.visualOperator("d", register);
      case "c":
      case "s":
        return this.visualOperator("c", register);
      case "y":
        return this.visualOperator("y", register);
      case "D":
      case "X":
        return this.visualOperator("d", register, this.selectedLines());
      case "C":
      case "R":
        return this.visualOperator("c", register, this.selectedLines());
      case "Y":
        return this.visualOperator("y", register, this.selectedLines());
      case ">":
      case "<":
        return this.visualOperator(name, register, this.selectedLines(), times);
      case "u":
      case "gu":
        return this.visualOperator("gu", register);
      case "U":
      case "gU":
        return this.visualOperator("gU", register);
      case "~":
      case "g~":
        return this.visualOperator("g~", register);
      case "J":
      case "gJ": {
        const selected = this.selectedLines();
        const several = text.slice(selected.from, selected.to).includes("\n");
        const span = several || selected.to === text.length ? selected : { ...selected, to: lineEnd(text, selected.to + 1) };
        this.setMode("normal");
        if (!several && selected.to === text.length) return this.place(linewise ? selected.from : Math.min(anchor, cursor));
        return this.join(span, name === "J");
      }
      case "r": {
        const { from, to } = this.selection();
        const start = Math.min(anchor, cursor);
        this.setMode("normal");
        const covered = Array.from(new Intl.Segmenter().segment(text.slice(from, to)), ({ segment }) => (segment === "\n" ? segment : char));
        this.replace(from, to, covered.join(""));
        return this.place(linewise ? from : start);
      }
      case "p":
      case "P": {
        const source = this.read(register);
        return source ? this.putOverSelection(source, times, name === "P", register) : this.fail();
      }
      case "o":
      case "O":
        state.anchor = cursor;
        return this.place(anchor);
      case "I":
      case "A": {
        const span = this.selection();
        const end = !linewise && text[span.to - 1] === "\n" ? span.to - 1 : span.to;
        return this.startInsert(name === "I" ? lineStart(text, span.from) : Math.max(span.from, end), { repeat: times });
      }
      case "S": {
        const { from, to } = this.selection();
        this.setMode("normal");
        const end = !linewise && text[to - 1] === "\n" ? to - 1 : to;
        const { before, after } = delimiters(char);
        const added =
          linewise && state.multiline
            ? addSurroundLines(text, from, end, char)
            : { text: text.slice(0, from) + before + text.slice(from, end) + after + text.slice(end), cursor: from };
        state.text = added.text;
        return this.place(added.cursor);
      }
      case "v":
      case "V": {
        const mode = name === "v" ? "visual" : "visual-line";
        if (state.mode !== mode) state.mode = mode;
        else {
          this.setMode("normal");
          this.place(cursor);
        }
        return;
      }
      case "gv": {
        const last = state.lastSelection;
        if (!last) return this.fail();
        state.lastSelection = { anchor, cursor, mode: state.mode };
        state.mode = last.mode;
        state.anchor = last.anchor;
        return this.place(last.cursor);
      }
      case "Ctrl+a":
        return this.selectAll();
    }
  }
}

function isRepeatable(command: VimCommand): boolean {
  if (command.kind === "motion" || command.kind === "object") return false;
  if (command.kind === "operator") return command.operator !== "y";
  return command.kind !== "action" || !(UNREPEATABLE_ACTIONS.includes(command.name) || command.name.toLowerCase() === "y");
}

function shapeOf({ text, anchor, cursor, mode, column }: VimState): VimSelectionShape {
  const low = Math.min(anchor, cursor);
  const high = Math.max(anchor, cursor);
  const lines = countLines(text.slice(low, high));
  const columns = lines > 1 ? columnOf(text, high) + 1 : columnOf(text, high) - columnOf(text, low) + 1;
  return { linewise: mode === "visual-line", lines, columns: column === Infinity ? Infinity : columns };
}

function pushUndo(state: VimState, before: VimSnapshot): void {
  if (before.text === state.text) return;
  state.undo = [...state.undo, { before, after: state.text }].slice(-VIM_UNDO_LIMIT);
  state.redo = [];
}

/** Types over the character under the cursor, as `R` does. */
function overwrite(state: VimState, char: string): void {
  const { text, cursor } = state;
  const to = atLineEnd(text, cursor) || char === "\n" ? cursor : nextChar(text, cursor);
  state.text = text.slice(0, cursor) + char + text.slice(to);
  state.cursor = cursor + char.length;
}

function restoreOverwritten(state: VimState): void {
  const { insert, cursor } = state;
  if (!insert || cursor <= insert.start.cursor) {
    state.cursor = cursor > lineStart(state.text, cursor) ? previousChar(state.text, cursor) : cursor;
    if (insert) insert.start = { text: state.text, cursor: state.cursor };
    return;
  }
  const typed = state.text.slice(insert.start.cursor, previousChar(state.text, cursor));
  state.text = insert.start.text;
  state.cursor = insert.start.cursor;
  for (const char of typed) overwrite(state, char);
}

/** What was typed since the insertion started, or null when the caret left it. */
function typedInsertion({ text, cursor }: VimState, start: VimSnapshot): { deleteBefore: number; text: string } | null {
  const rest = start.text.slice(start.cursor);
  if (text.slice(cursor) !== rest) return null;
  let kept = 0;
  while (kept < start.cursor && kept < cursor && text[kept] === start.text[kept]) kept += 1;
  return { deleteBefore: start.cursor - kept, text: text.slice(kept, cursor) };
}

function finishInsert(state: VimState): void {
  const { insert } = state;
  state.insert = null;
  if (!insert) return;
  const replacing = state.mode === "replace";
  const typed = replacing ? { deleteBefore: 0, text: state.text.slice(insert.start.cursor, state.cursor) } : typedInsertion(state, insert.start);
  if (insert.recorded && state.lastChange) state.lastChange = { ...state.lastChange, insertion: typed };
  if (typed) {
    for (let left = insert.repeat - 1; left > 0; left -= 1) {
      const text = insert.opensLine ? `\n${typed.text}` : typed.text;
      if (replacing) for (const char of text) overwrite(state, char);
      else {
        state.text = state.text.slice(0, state.cursor) + text + state.text.slice(state.cursor);
        state.cursor += text.length;
      }
    }
  }
  pushUndo(state, insert.undo);
  state.insertedAt = state.cursor;
  state.mode = "normal";
  state.cursor = state.cursor > lineStart(state.text, state.cursor) ? previousChar(state.text, state.cursor) : state.cursor;
  state.column = columnOf(state.text, state.cursor);
}

function result(state: VimState, handled: boolean, run?: Run): VimKeyResult {
  return { state, handled, yanked: run?.yanked ?? null, vertical: run?.vertical ?? 0 };
}

function leaveWithEscape(state: VimState): VimKeyResult {
  if (state.keys.length > 0) return result({ ...state, keys: [] }, true);
  if (!isVisual(state.mode)) return result(state, false);
  const cursor = clampToLine(state.text, state.cursor);
  const lastSelection = { anchor: state.anchor, cursor: state.cursor, mode: state.mode };
  return result({ ...state, mode: "normal", cursor, lastSelection, column: state.column === Infinity ? Infinity : columnOf(state.text, cursor) }, true);
}

function pressInReplace(state: VimState, key: string): VimKeyResult {
  const draft = { ...state, insert: state.insert && { ...state.insert } };
  if (key === "Backspace") restoreOverwritten(draft);
  else if (Array.from(key).length === 1) overwrite(draft, key);
  else return result(state, false);
  return result(draft, true);
}

/** Leaves insert or replace mode, closing the undo step. */
export function leaveInsert(state: VimState): VimState {
  const draft = { ...state, keys: [] };
  finishInsert(draft);
  return draft;
}

export function pressKey(state: VimState, key: string): VimKeyResult {
  if (state.mode === "insert" || state.mode === "replace") {
    if (key === "Escape") return result(leaveInsert(state), true);
    return state.mode === "replace" ? pressInReplace(state, key) : result(state, false);
  }
  if (key === "Escape") return leaveWithEscape(state);
  const visual = isVisual(state.mode);
  const keys = [...state.keys, key];
  const parsed = parseKeys(keys, visual);
  if (parsed.status === "pending") return result({ ...state, keys }, true);
  const idle: VimState = { ...state, keys: [] };
  if (parsed.status === "invalid") return result(idle, true);
  const run = new Run({ ...idle });
  run.execute(parsed);
  const next = run.state;
  if (run.failed) return result({ ...idle, lastFind: next.lastFind }, true, run);
  const travelled = next.undo !== state.undo || next.redo !== state.redo;
  const before = { text: state.text, cursor: visual ? Math.min(state.anchor, state.cursor) : state.cursor };
  if (next.insert) next.insert.undo = next.text === state.text ? next.insert.undo : before;
  if (isRepeatable(parsed.command)) {
    next.lastChange = { command: parsed.command, count: parsed.count, register: parsed.register, shape: visual ? shapeOf(state) : null, insertion: null };
  }
  if (!next.insert && !travelled) pushUndo(next, before);
  return result(next, true, run);
}

/** Whether `key` completes a command that reads the unnamed register. */
export function readsClipboard(state: VimState, key: string): boolean {
  if (key !== "p" && key !== "P") return false;
  if (state.mode === "insert" || state.mode === "replace") return false;
  const parsed = parseKeys([...state.keys, key], isVisual(state.mode));
  return parsed.status === "done" && parsed.command.kind === "action" && parsed.command.name === key && (parsed.register === null || CLIPBOARD_REGISTERS.includes(parsed.register));
}

/** Takes in text and caret the browser changed; `reset` when the app replaced the value. */
export function syncState(state: VimState, text: string, cursor: number, reset: boolean): VimState {
  if (reset) {
    const { register, named, lastChange, lastFind, multiline, mode } = state;
    const kept = mode === "insert" || mode === "replace" ? "insert" : "normal";
    return createVimState(text, cursor, { multiline, mode: kept, shared: { register, named, lastChange, lastFind } });
  }
  if (state.mode === "insert" || state.mode === "replace") return { ...state, text, cursor };
  const next: VimState = { ...state, text, keys: [], mode: text === state.text ? state.mode : "normal", cursor: clampToLine(text, cursor) };
  next.column = columnOf(text, next.cursor);
  pushUndo(next, { text: state.text, cursor: state.cursor });
  return next;
}
