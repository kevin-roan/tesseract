import { LAYOUT } from "../constants";
import type { AutocompleteItem, ComposerAttachment, ComposerState, KeyEvent } from "../types";

export type ComposerAction = "submit" | "escape" | "leader" | "diff" | "files" | "projects" | "sessions" | "quit" | "undo";

export interface ComposerKeyOptions {
  vimEscape: string;
  now?: number;
  keyLeader?: string;
}

export interface ComposerKeyResult {
  state: ComposerState;
  action?: ComposerAction;
  handled: boolean;
}

export interface TriggerMatch {
  kind: "slash" | "file";
  query: string;
  start: number;
  end: number;
}

export function createComposerState(vimMode = false): ComposerState {
  return {
    text: "",
    cursor: 0,
    vimMode,
    mode: vimMode ? "normal" : "insert",
    history: [],
    historyIndex: -1,
    draftBeforeHistory: "",
    undoStack: [],
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
    attachments: [],
    nextAttachmentId: 1,
  };
}

export function composerAttachments(text: string, attachments: readonly ComposerAttachment[]): ComposerAttachment[] {
  return attachments
    .filter(({ token }) => text.includes(token))
    .sort((a, b) => text.indexOf(a.token) - text.indexOf(b.token));
}

export function setComposerVimMode(state: ComposerState, vimMode: boolean): ComposerState {
  return {
    ...state,
    vimMode,
    mode: vimMode ? state.mode : "insert",
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

function clampCursor(text: string, cursor: number): number {
  return Math.max(0, Math.min(cursor, text.length));
}

function pushUndo(state: ComposerState): ComposerState["undoStack"] {
  const top = state.undoStack[state.undoStack.length - 1];
  if (top && top.text === state.text && top.cursor === state.cursor) return state.undoStack;
  const next = [...state.undoStack, { text: state.text, cursor: state.cursor }];
  return next.length > LAYOUT.maxUndoEntries ? next.slice(next.length - LAYOUT.maxUndoEntries) : next;
}

function popUndo(state: ComposerState): ComposerState | null {
  if (state.undoStack.length === 0) return null;
  const prev = state.undoStack[state.undoStack.length - 1];
  if (!prev) return null;
  return {
    ...state,
    text: prev.text,
    cursor: clampCursor(prev.text, prev.cursor),
    undoStack: state.undoStack.slice(0, -1),
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

export function resetComposerText(state: ComposerState, pushHistory = false): ComposerState {
  const trimmed = state.text.trim();
  let history = state.history;
  if (pushHistory && trimmed.length > 0 && history[history.length - 1] !== state.text) {
    history = [...history, state.text];
    if (history.length > LAYOUT.maxPromptHistory) {
      history = history.slice(history.length - LAYOUT.maxPromptHistory);
    }
  }
  return {
    ...state,
    text: "",
    cursor: 0,
    history,
    attachments: state.attachments.filter(({ token }) => history.some((entry) => entry.includes(token))),
    historyIndex: -1,
    draftBeforeHistory: "",
    undoStack: [],
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

export function setComposerText(state: ComposerState, text: string, cursor?: number): ComposerState {
  const nextCursor = clampCursor(text, cursor ?? text.length);
  return {
    ...state,
    text,
    cursor: nextCursor,
    undoStack: text === state.text ? state.undoStack : pushUndo(state),
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

export function insertComposerText(state: ComposerState, insert: string): ComposerState {
  if (!insert) return state;
  const normalized = insert.replace(/\r\n?/g, "\n");
  const pos = clampCursor(state.text, state.cursor);
  const text = `${state.text.slice(0, pos)}${normalized}${state.text.slice(pos)}`;
  return {
    ...state,
    text,
    cursor: pos + normalized.length,
    undoStack: pushUndo(state),
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

export function composerLineInfo(state: ComposerState): { lines: string[]; row: number; col: number } {
  const lines = state.text.split("\n");
  const pos = clampCursor(state.text, state.cursor);
  let remaining = pos;
  for (let i = 0; i < lines.length; i += 1) {
    const len = (lines[i] ?? "").length;
    if (remaining <= len) return { lines, row: i, col: remaining };
    remaining -= len + 1;
  }
  const lastRow = lines.length - 1;
  return { lines, row: lastRow, col: (lines[lastRow] ?? "").length };
}

function lineStartOffset(text: string, cursor: number): number {
  const idx = text.lastIndexOf("\n", Math.max(0, cursor - 1));
  return idx === -1 ? 0 : idx + 1;
}

function lineEndOffset(text: string, cursor: number): number {
  const idx = text.indexOf("\n", cursor);
  return idx === -1 ? text.length : idx;
}

function offsetForRowCol(lines: readonly string[], row: number, col: number): number {
  const clampedRow = Math.max(0, Math.min(row, lines.length - 1));
  let offset = 0;
  for (let i = 0; i < clampedRow; i += 1) offset += (lines[i] ?? "").length + 1;
  return offset + Math.max(0, Math.min(col, (lines[clampedRow] ?? "").length));
}

function isWordChar(ch: string): boolean {
  return /[A-Za-z0-9_]/.test(ch);
}

function nextWordStart(text: string, cursor: number): number {
  let i = cursor;
  const chAt = (idx: number) => text.charAt(idx);
  if (i >= text.length) return text.length;
  if (isWordChar(chAt(i))) {
    while (i < text.length && isWordChar(chAt(i))) i += 1;
  } else if (!/\s/.test(chAt(i))) {
    while (i < text.length && !isWordChar(chAt(i)) && !/\s/.test(chAt(i))) i += 1;
  }
  while (i < text.length && /\s/.test(chAt(i))) i += 1;
  return i;
}

function prevWordStart(text: string, cursor: number): number {
  let i = Math.max(0, cursor);
  const chAt = (idx: number) => text.charAt(idx);
  while (i > 0 && /\s/.test(chAt(i - 1))) i -= 1;
  if (i === 0) return 0;
  if (isWordChar(chAt(i - 1))) {
    while (i > 0 && isWordChar(chAt(i - 1))) i -= 1;
  } else {
    while (i > 0 && !isWordChar(chAt(i - 1)) && !/\s/.test(chAt(i - 1))) i -= 1;
  }
  return i;
}

function wordEndOffset(text: string, cursor: number): number {
  let i = Math.min(text.length, cursor + 1);
  const chAt = (idx: number) => text.charAt(idx);
  while (i < text.length && /\s/.test(chAt(i))) i += 1;
  if (i >= text.length) return text.length;
  if (isWordChar(chAt(i))) {
    while (i + 1 < text.length && isWordChar(chAt(i + 1))) i += 1;
  } else {
    while (i + 1 < text.length && !isWordChar(chAt(i + 1)) && !/\s/.test(chAt(i + 1))) i += 1;
  }
  return i;
}

function deletePrevWord(state: ComposerState): ComposerState {
  const pos = clampCursor(state.text, state.cursor);
  if (pos === 0) return state;
  const start = prevWordStart(state.text, pos);
  return {
    ...state,
    text: `${state.text.slice(0, start)}${state.text.slice(pos)}`,
    cursor: start,
    undoStack: pushUndo(state),
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

function deleteCurrentLine(state: ComposerState): ComposerState {
  if (!state.text) return { ...state, pendingKey: "" };
  const start = lineStartOffset(state.text, state.cursor);
  const end = lineEndOffset(state.text, state.cursor);
  let cutStart = start;
  let cutEnd = end;
  if (end < state.text.length) {
    cutEnd = end + 1;
  } else if (start > 0) {
    cutStart = start - 1;
  }
  const text = `${state.text.slice(0, cutStart)}${state.text.slice(cutEnd)}`;
  return {
    ...state,
    text,
    cursor: clampCursor(text, cutStart),
    undoStack: pushUndo(state),
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

function historyPrev(state: ComposerState): ComposerState {
  if (state.history.length === 0) return state;
  if (state.historyIndex === -1) {
    const nextIdx = state.history.length - 1;
    const text = state.history[nextIdx] ?? "";
    return {
      ...state,
      draftBeforeHistory: state.text,
      historyIndex: nextIdx,
      text,
      cursor: text.length,
      pendingKey: "",
      pendingEscape: "",
      pendingEscapeAt: 0,
    };
  }
  if (state.historyIndex === 0) return state;
  const nextIdx = state.historyIndex - 1;
  const text = state.history[nextIdx] ?? "";
  return {
    ...state,
    historyIndex: nextIdx,
    text,
    cursor: text.length,
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

function historyNext(state: ComposerState): ComposerState {
  if (state.historyIndex === -1) return state;
  const nextIdx = state.historyIndex + 1;
  if (nextIdx >= state.history.length) {
    const text = state.draftBeforeHistory;
    return {
      ...state,
      historyIndex: -1,
      draftBeforeHistory: "",
      text,
      cursor: text.length,
      pendingKey: "",
      pendingEscape: "",
      pendingEscapeAt: 0,
    };
  }
  const text = state.history[nextIdx] ?? "";
  return {
    ...state,
    historyIndex: nextIdx,
    text,
    cursor: text.length,
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

function moveVertical(state: ComposerState, delta: -1 | 1): ComposerState {
  const { lines, row, col } = composerLineInfo(state);
  const targetRow = row + delta;
  if (targetRow < 0) return historyPrev(state);
  if (targetRow >= lines.length) return historyNext(state);
  return {
    ...state,
    cursor: offsetForRowCol(lines, targetRow, col),
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

function printableChar(ev: KeyEvent): string | null {
  if (ev.ctrl || ev.alt || ev.meta) return null;
  if (ev.name === "space") return " ";
  if (ev.raw.length === 1 && ev.raw.charCodeAt(0) >= 32 && ev.raw.charCodeAt(0) !== 127) return ev.raw;
  if (ev.name.length === 1 && ev.name.charCodeAt(0) >= 32 && ev.name.charCodeAt(0) !== 127) return ev.name;
  return null;
}

function isEnterKey(ev: KeyEvent): boolean {
  return ev.name === "return" || ev.name === "enter";
}

function enterNormalMode(state: ComposerState): ComposerState {
  const { col } = composerLineInfo(state);
  return {
    ...state,
    mode: "normal",
    cursor: col > 0 ? state.cursor - 1 : state.cursor,
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}

function handleInsertChar(state: ComposerState, ch: string, vimEscape: string, now: number): ComposerState {
  const canCheckEscape = state.vimMode && state.mode === "insert" && vimEscape.length >= 2;
  if (!canCheckEscape) return insertComposerText(state, ch);

  const withinTimeout = state.pendingEscape.length > 0 && now - state.pendingEscapeAt <= LAYOUT.vimEscapeTimeoutMs;
  const prefix = withinTimeout ? state.pendingEscape : "";
  const candidate = prefix + ch;
  const beforeCursor = state.text.slice(0, state.cursor);

  if (candidate === vimEscape && beforeCursor.endsWith(prefix)) {
    const trimmed = `${beforeCursor.slice(0, beforeCursor.length - prefix.length)}${state.text.slice(state.cursor)}`;
    const nextCursor = Math.max(0, state.cursor - prefix.length);
    return enterNormalMode({
      ...state,
      text: trimmed,
      cursor: nextCursor,
    });
  }

  const inserted = insertComposerText(state, ch);
  if (vimEscape.startsWith(candidate)) {
    return { ...inserted, pendingEscape: candidate, pendingEscapeAt: now };
  }
  if (vimEscape.startsWith(ch)) {
    return { ...inserted, pendingEscape: ch, pendingEscapeAt: now };
  }
  return inserted;
}

function handleCommonEditingKey(state: ComposerState, ev: KeyEvent): ComposerKeyResult | null {
  if (isEnterKey(ev) && (ev.shift || ev.alt)) {
    return { state: insertComposerText(state, "\n"), handled: true };
  }
  if (ev.ctrl && ev.name === "j") {
    return { state: insertComposerText(state, "\n"), handled: true };
  }
  if (ev.ctrl && ev.name === "a") {
    return { state: { ...state, cursor: lineStartOffset(state.text, state.cursor), pendingKey: "", pendingEscape: "" }, handled: true };
  }
  if (ev.ctrl && ev.name === "e") {
    return { state: { ...state, cursor: lineEndOffset(state.text, state.cursor), pendingKey: "", pendingEscape: "" }, handled: true };
  }
  if (ev.ctrl && ev.name === "w") {
    return { state: deletePrevWord(state), handled: true };
  }
  if (ev.ctrl && ev.name === "u") {
    const start = lineStartOffset(state.text, state.cursor);
    if (start === state.cursor) return { state, handled: true };
    return {
      state: {
        ...state,
        text: `${state.text.slice(0, start)}${state.text.slice(state.cursor)}`,
        cursor: start,
        undoStack: pushUndo(state),
        pendingKey: "",
        pendingEscape: "",
      },
      handled: true,
    };
  }
  if (ev.ctrl && ev.name === "k") {
    const end = lineEndOffset(state.text, state.cursor);
    if (end === state.cursor) return { state, handled: true };
    return {
      state: {
        ...state,
        text: `${state.text.slice(0, state.cursor)}${state.text.slice(end)}`,
        undoStack: pushUndo(state),
        pendingKey: "",
        pendingEscape: "",
      },
      handled: true,
    };
  }
  if (ev.name === "home") {
    return { state: { ...state, cursor: lineStartOffset(state.text, state.cursor), pendingKey: "", pendingEscape: "" }, handled: true };
  }
  if (ev.name === "end") {
    return { state: { ...state, cursor: lineEndOffset(state.text, state.cursor), pendingKey: "", pendingEscape: "" }, handled: true };
  }
  if (ev.name === "left") {
    return { state: { ...state, cursor: Math.max(0, state.cursor - 1), pendingKey: "", pendingEscape: "" }, handled: true };
  }
  if (ev.name === "right") {
    return { state: { ...state, cursor: Math.min(state.text.length, state.cursor + 1), pendingKey: "", pendingEscape: "" }, handled: true };
  }
  if (ev.name === "up") {
    return { state: moveVertical(state, -1), handled: true };
  }
  if (ev.name === "down") {
    return { state: moveVertical(state, 1), handled: true };
  }
  if (ev.name === "backspace") {
    if (state.cursor === 0) return { state: { ...state, pendingKey: "", pendingEscape: "" }, handled: true };
    const before = state.text.slice(0, state.cursor);
    const start = state.cursor - (state.attachments.find(({ token }) => before.endsWith(token))?.token.length ?? 1);
    const text = `${state.text.slice(0, start)}${state.text.slice(state.cursor)}`;
    return {
      state: {
        ...state,
        text,
        cursor: start,
        undoStack: pushUndo(state),
        pendingKey: "",
        pendingEscape: "",
      },
      handled: true,
    };
  }
  if (ev.name === "delete") {
    if (state.cursor >= state.text.length) return { state: { ...state, pendingKey: "", pendingEscape: "" }, handled: true };
    const after = state.text.slice(state.cursor);
    const end = state.cursor + (state.attachments.find(({ token }) => after.startsWith(token))?.token.length ?? 1);
    const text = `${state.text.slice(0, state.cursor)}${state.text.slice(end)}`;
    return {
      state: {
        ...state,
        text,
        undoStack: pushUndo(state),
        pendingKey: "",
        pendingEscape: "",
      },
      handled: true,
    };
  }
  return null;
}

function handleVimNormalKey(state: ComposerState, ev: KeyEvent, options: ComposerKeyOptions): ComposerKeyResult {
  if (ev.name === "escape") {
    return { state: { ...state, pendingKey: "" }, action: "escape", handled: true };
  }
  if (isEnterKey(ev) && !ev.shift && !ev.alt && !ev.ctrl) {
    return { state: { ...state, pendingKey: "" }, action: "submit", handled: true };
  }
  const common = handleCommonEditingKey(state, ev);
  if (common) return common;

  if (ev.ctrl || ev.alt || ev.meta) return { state, handled: false };
  const ch = printableChar(ev);
  if (!ch) return { state, handled: false };

  if (state.pendingKey === "d") {
    if (ch === "d") return { state: deleteCurrentLine(state), handled: true };
    state = { ...state, pendingKey: "" };
  } else if (state.pendingKey === "g") {
    if (ch === "g") {
      if (!state.text) return { state: { ...state, pendingKey: "" }, handled: false };
      return { state: { ...state, cursor: 0, pendingKey: "" }, handled: true };
    }
    state = { ...state, pendingKey: "" };
  }

  if (ch === " " && options.keyLeader === "Space") {
    return { state: { ...state, pendingKey: "" }, action: "leader", handled: true };
  }
  if (ch === "d") return { state: { ...state, pendingKey: "d" }, handled: true };
  if (ch === "g") return { state: { ...state, pendingKey: "g" }, handled: true };
  if (ch === "G") {
    if (!state.text) return { state: { ...state, pendingKey: "" }, handled: false };
    return { state: { ...state, cursor: state.text.length, pendingKey: "" }, handled: true };
  }
  if (ch === "i") return { state: { ...state, mode: "insert", pendingKey: "" }, handled: true };
  if (ch === "a") {
    const end = lineEndOffset(state.text, state.cursor);
    const cursor = state.cursor < end ? state.cursor + 1 : state.cursor;
    return { state: { ...state, mode: "insert", cursor, pendingKey: "" }, handled: true };
  }
  if (ch === "A") {
    return { state: { ...state, mode: "insert", cursor: lineEndOffset(state.text, state.cursor), pendingKey: "" }, handled: true };
  }
  if (ch === "I") {
    const start = lineStartOffset(state.text, state.cursor);
    let cursor = start;
    while (cursor < state.text.length && (state.text[cursor] === " " || state.text[cursor] === "\t")) cursor += 1;
    return { state: { ...state, mode: "insert", cursor, pendingKey: "" }, handled: true };
  }
  if (ch === "o") {
    const end = lineEndOffset(state.text, state.cursor);
    const text = `${state.text.slice(0, end)}\n${state.text.slice(end)}`;
    return {
      state: { ...state, mode: "insert", text, cursor: end + 1, undoStack: pushUndo(state), pendingKey: "" },
      handled: true,
    };
  }
  if (ch === "O") {
    const start = lineStartOffset(state.text, state.cursor);
    const text = `${state.text.slice(0, start)}\n${state.text.slice(start)}`;
    return {
      state: { ...state, mode: "insert", text, cursor: start, undoStack: pushUndo(state), pendingKey: "" },
      handled: true,
    };
  }
  if (ch === "h") return { state: { ...state, cursor: Math.max(0, state.cursor - 1), pendingKey: "" }, handled: true };
  if (ch === "l") return { state: { ...state, cursor: Math.min(state.text.length, state.cursor + 1), pendingKey: "" }, handled: true };
  if (ch === "j") return { state: moveVertical(state, 1), handled: true };
  if (ch === "k") return { state: moveVertical(state, -1), handled: true };
  if (ch === "w") return { state: { ...state, cursor: nextWordStart(state.text, state.cursor), pendingKey: "" }, handled: true };
  if (ch === "b") return { state: { ...state, cursor: prevWordStart(state.text, state.cursor), pendingKey: "" }, handled: true };
  if (ch === "e") return { state: { ...state, cursor: wordEndOffset(state.text, state.cursor), pendingKey: "" }, handled: true };
  if (ch === "0") return { state: { ...state, cursor: lineStartOffset(state.text, state.cursor), pendingKey: "" }, handled: true };
  if (ch === "$") return { state: { ...state, cursor: lineEndOffset(state.text, state.cursor), pendingKey: "" }, handled: true };
  if (ch === "x") {
    if (state.cursor >= state.text.length) return { state: { ...state, pendingKey: "" }, handled: true };
    const text = `${state.text.slice(0, state.cursor)}${state.text.slice(state.cursor + 1)}`;
    return {
      state: { ...state, text, cursor: clampCursor(text, state.cursor), undoStack: pushUndo(state), pendingKey: "" },
      handled: true,
    };
  }
  if (ch === "u") {
    const undone = popUndo(state);
    return { state: undone ?? { ...state, pendingKey: "" }, action: undone ? "undo" : undefined, handled: true };
  }
  if (ch === "/") {
    return { state: insertComposerText({ ...state, mode: "insert" }, "/"), handled: true };
  }
  return { state: { ...state, pendingKey: "" }, handled: false };
}

export function handleComposerKey(state: ComposerState, ev: KeyEvent, options: ComposerKeyOptions): ComposerKeyResult {
  if (ev.paste !== undefined) {
    return { state: insertComposerText(state, ev.paste), handled: true };
  }
  if (state.vimMode && state.mode === "normal") {
    return handleVimNormalKey(state, ev, options);
  }
  if (ev.name === "escape") {
    if (state.vimMode) return { state: enterNormalMode(state), handled: true };
    return { state: { ...state, pendingEscape: "", pendingEscapeAt: 0 }, action: "escape", handled: true };
  }
  if (isEnterKey(ev) && !ev.shift && !ev.alt && !ev.ctrl) {
    return { state: { ...state, pendingEscape: "", pendingEscapeAt: 0 }, action: "submit", handled: true };
  }
  const common = handleCommonEditingKey(state, ev);
  if (common) return common;

  const ch = printableChar(ev);
  if (ch !== null) {
    return {
      state: handleInsertChar(state, ch, options.vimEscape, options.now ?? Date.now()),
      handled: true,
    };
  }
  return { state, handled: false };
}

export function detectTrigger(state: ComposerState): TriggerMatch | null {
  const pos = clampCursor(state.text, state.cursor);
  const before = state.text.slice(0, pos);
  if (!before.includes("\n") && before.startsWith("/") && !/\s/.test(before)) {
    return { kind: "slash", query: before.slice(1), start: 0, end: pos };
  }
  const fileMatch = /(^|\s)@([^\s]*)$/.exec(before);
  if (fileMatch) {
    const prefix = fileMatch[1] ?? "";
    const query = fileMatch[2] ?? "";
    const start = fileMatch.index + prefix.length;
    return { kind: "file", query, start, end: pos };
  }
  return null;
}

export function applyAutocomplete(state: ComposerState, item: AutocompleteItem): ComposerState {
  const trigger = detectTrigger(state);
  if (!trigger) return state;
  const after = state.text.slice(trigger.end);
  const needsSpace = item.kind === "file" && !item.insert.endsWith(" ") && !after.startsWith(" ");
  const inserted = needsSpace ? `${item.insert} ` : item.insert;
  const text = `${state.text.slice(0, trigger.start)}${inserted}${after}`;
  return {
    ...state,
    text,
    cursor: trigger.start + inserted.length,
    undoStack: pushUndo(state),
    pendingKey: "",
    pendingEscape: "",
    pendingEscapeAt: 0,
  };
}
