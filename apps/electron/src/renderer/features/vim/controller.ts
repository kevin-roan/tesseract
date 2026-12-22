import { VIM_ESCAPE_WINDOW_MS, VIM_MODIFIER_KEYS, VIM_TYPING_INPUTS } from "./constants";
import { markField, unmarkField } from "./dom/attributes";
import { VimClipboard } from "./dom/clipboard";
import { editText, hasPopup, isMultiline, selectionOf, selectText, sendKey, type VimField, vimFieldOf } from "./dom/field";
import { isTyped, vimKey } from "./dom/keys";
import { revealCaret } from "./dom/reveal";
import { atLineEnd, clampToLine, columnOf, createVimState, EMPTY_SHARED, leaveInsert, nextChar, pressKey, previousChar, readsClipboard, selectionSpan, syncState } from "./engine";
import { clearVimStatus, publishVimStatus } from "./store";
import type { VimKeyResult, VimShared, VimState } from "./types";

const types = (state: VimState): boolean => state.mode === "insert" || state.mode === "replace";

function drawnSelection(state: VimState): { start: number; end: number; backward: boolean } {
  const { text, cursor, anchor, mode } = state;
  if (types(state)) return { start: cursor, end: cursor, backward: false };
  if (mode === "normal") return { start: cursor, end: atLineEnd(text, cursor) ? cursor : nextChar(text, cursor), backward: false };
  const { from, to } = selectionSpan(text, anchor, cursor, mode === "visual-line");
  return { start: from, end: to, backward: cursor < anchor };
}

/** Drives every text field of one window: keys go to the engine, its state goes back to the field. */
export class VimController {
  private readonly states = new WeakMap<VimField, VimState>();
  private readonly clipboard = new VimClipboard();
  private readonly listeners = new AbortController();
  private shared: VimShared = EMPTY_SHARED;
  private active: VimField | null = null;
  private typed = { keys: "", at: 0 };
  private queue: string[] | null = null;
  private editing = false;
  private forwarding = false;
  private pointerDown = false;
  /** The browser may still move the selection of a field that just got focus. */
  private settling = false;

  constructor(private escape: string) {
    const { signal } = this.listeners;
    const capture = { capture: true, signal };
    document.addEventListener("keydown", this.onKeyDown, capture);
    document.addEventListener("beforeinput", this.onBeforeInput, capture);
    document.addEventListener("input", this.onInput, capture);
    document.addEventListener("focusin", this.onFocusIn, capture);
    document.addEventListener("focusout", this.onFocusOut, capture);
    document.addEventListener("pointerdown", this.onPointerDown, capture);
    document.addEventListener("pointerup", this.onPointerUp, capture);
    document.addEventListener("pointercancel", this.onPointerUp, capture);
    document.addEventListener("selectionchange", this.onSelectionChange, capture);
    for (const name of ["copy", "cut", "paste"] as const) document.addEventListener(name, this.onClipboardEvent, capture);
    window.addEventListener("keydown", this.onUnhandledEnter, { signal });
    this.focus(vimFieldOf(document.activeElement));
  }

  setEscape(escape: string): void {
    this.escape = escape;
  }

  dispose(): void {
    this.listeners.abort();
    const field = this.active;
    this.blur();
    if (!field) return;
    const { start } = selectionOf(field);
    selectText(field, start, start);
  }

  private focus(field: VimField | null): void {
    this.blur();
    if (!field) return;
    this.active = field;
    const state = this.current(field);
    this.show(field, state);
    if (!types(state)) this.redrawSoon();
  }

  private blur(): void {
    const field = this.active;
    this.active = null;
    this.typed = { keys: "", at: 0 };
    this.queue = null;
    if (!field) return;
    const state = this.states.get(field);
    if (state && !types(state)) this.states.set(field, { ...state, mode: "normal", cursor: clampToLine(state.text, state.cursor), keys: [] });
    unmarkField(field);
    clearVimStatus(field);
  }

  /** The field's state, after taking in a value the app replaced. */
  private current(field: VimField): VimState {
    const text = field.value;
    const known = this.states.get(field);
    let state: VimState;
    if (!known) state = createVimState(text, selectionOf(field).start, { multiline: isMultiline(field), shared: this.shared });
    else if (known.text !== text) state = syncState(known, text, selectionOf(field).start, true);
    else state = known;
    state = { ...state, ...this.shared };
    this.states.set(field, state);
    return state;
  }

  /** Follows a caret or selection the user or the app moved. */
  private adoptSelection(field: VimField, state: VimState): VimState {
    const actual = selectionOf(field);
    const drawn = drawnSelection(state);
    if (actual.start === drawn.start && actual.end === drawn.end) return state;
    if (state.mode === "insert") return { ...state, cursor: actual.start };
    if (state.mode === "replace") return { ...state, cursor: actual.start, insert: state.insert && { ...state.insert, start: { text: state.text, cursor: actual.start } } };
    if (actual.start === actual.end) {
      const cursor = clampToLine(state.text, actual.start);
      return { ...state, mode: "normal", cursor, keys: [], column: columnOf(state.text, cursor) };
    }
    const last = previousChar(state.text, actual.end);
    const [anchor, cursor] = actual.backward ? [last, actual.start] : [actual.start, last];
    return { ...state, mode: "visual", anchor, cursor, keys: [] };
  }

  private synced(field: VimField): VimState {
    const state = this.adoptSelection(field, this.current(field));
    this.states.set(field, state);
    return state;
  }

  private show(field: VimField, state: VimState): void {
    const pending = state.keys.join("");
    markField(field, state.mode, pending);
    publishVimStatus({ field, mode: state.mode, pending });
  }

  private draw(field: VimField, state: VimState): void {
    this.show(field, state);
    if (document.activeElement !== field) return;
    const { start, end, backward } = drawnSelection(state);
    selectText(field, start, end, backward);
    revealCaret(field, state.cursor);
  }

  private redraw(): void {
    if (this.active && !this.pointerDown) this.draw(this.active, this.current(this.active));
  }

  private redrawSoon(): void {
    this.settling = true;
    setTimeout(() => {
      this.settling = false;
      this.redraw();
    });
  }

  private commit(field: VimField, next: VimState): void {
    let state = next;
    if (state.text !== field.value) {
      this.editing = true;
      editText(field, state.text);
      this.editing = false;
      if (field.value !== state.text) state = syncState(state, field.value, Math.min(state.cursor, field.value.length), true);
    }
    this.shared = { register: state.register, named: state.named, lastChange: state.lastChange, lastFind: state.lastFind };
    this.states.set(field, state);
    this.draw(field, state);
  }

  private apply(field: VimField, before: VimState, { state, yanked, vertical }: VimKeyResult): void {
    this.commit(field, state);
    if (yanked !== null) this.clipboard.write(yanked);
    else if (state.register !== before.register) this.clipboard.outdate();
    this.forward(field, vertical < 0 ? "ArrowUp" : "ArrowDown", Math.abs(vertical));
  }

  private forward(field: VimField, key: string, times = 1): void {
    this.forwarding = true;
    for (let left = times; left > 0; left -= 1) sendKey(field, key);
    this.forwarding = false;
  }

  /** `p` waits for the clipboard; keys pressed meanwhile run after it. */
  private async pasteThenDrain(field: VimField, key: string): Promise<void> {
    this.queue = [];
    const register = await this.clipboard.changed();
    if (register) this.shared = { ...this.shared, register };
    if (this.active !== field) return;
    const keys = [key, ...(this.queue ?? [])];
    this.queue = null;
    keys.forEach((next, index) => {
      const state = this.synced(field);
      if (index > 0 && this.queue) this.queue.push(next);
      else if (index > 0 && readsClipboard(state, next)) void this.pasteThenDrain(field, next);
      else if (state.mode === "insert" && isTyped(next)) this.commit(field, { ...state, text: state.text.slice(0, state.cursor) + next + state.text.slice(state.cursor), cursor: state.cursor + next.length });
      else this.apply(field, state, pressKey(state, next));
    });
  }

  private consume(event: Event): void {
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.forwarding || event.defaultPrevented || event.isComposing || VIM_MODIFIER_KEYS.includes(event.key)) return;
    const field = vimFieldOf(event.target);
    if (!field) {
      if (event.target === this.active) this.blur();
      return;
    }
    if (field !== this.active) this.focus(field);
    const key = vimKey(event);
    if (this.queue) {
      if (key === null) return;
      this.queue.push(key);
      return this.consume(event);
    }
    const state = this.synced(field);
    if (types(state)) this.typeKey(event, field, state, key);
    else this.commandKey(event, field, state, key);
  };

  private typeKey(event: KeyboardEvent, field: VimField, state: VimState, key: string | null): void {
    if (key === "Escape") {
      const popup = hasPopup(field);
      this.apply(field, state, pressKey(state, key));
      if (popup) event.preventDefault();
      else this.consume(event);
      return;
    }
    if (key !== null && this.completesEscape(event, field, state, key)) return this.consume(event);
    if (state.mode !== "replace" || key === null) return;
    const result = pressKey(state, key);
    if (!result.handled) return;
    this.apply(field, state, result);
    this.consume(event);
  }

  /** The keys of the escape sequence show as typed; the last one takes them back and leaves insert mode. */
  private completesEscape(event: KeyboardEvent, field: VimField, state: VimState, key: string): boolean {
    const { escape, typed } = this;
    const before = state.text.slice(0, state.cursor);
    const alive = typed.keys !== "" && event.timeStamp - typed.at <= VIM_ESCAPE_WINDOW_MS && before.endsWith(typed.keys);
    const keys = [alive ? typed.keys + key : key, key].find((candidate) => escape !== "" && escape.startsWith(candidate)) ?? "";
    this.typed = { keys, at: event.timeStamp };
    if (keys === "" || keys !== escape) return false;
    this.typed = { keys: "", at: 0 };
    const shown = escape.length - 1;
    let restored = state;
    if (state.mode === "replace") for (let left = shown; left > 0; left -= 1) restored = pressKey(restored, "Backspace").state;
    else restored = { ...state, text: before.slice(0, -shown) + state.text.slice(state.cursor), cursor: state.cursor - shown };
    this.commitLeaving(field, restored);
    return true;
  }

  private commitLeaving(field: VimField, state: VimState): void {
    this.commit(field, state);
    if (hasPopup(field)) this.forward(field, "Escape");
    this.commit(field, leaveInsert(this.current(field)));
  }

  private commandKey(event: KeyboardEvent, field: VimField, state: VimState, key: string | null): void {
    const listKey = (key === "ArrowUp" || key === "ArrowDown") && state.keys.length === 0 && (!state.multiline || hasPopup(field));
    if (listKey) return;
    const pressed = event.key === "Enter" && state.keys.length > 0 && !event.ctrlKey && !event.metaKey && !event.altKey ? "Enter" : key;
    if (pressed === null) {
      if (state.keys.length > 0) this.commit(field, { ...state, keys: [] });
      return;
    }
    if (this.clipboard.available && readsClipboard(state, pressed)) {
      void this.pasteThenDrain(field, pressed);
      return this.consume(event);
    }
    const result = pressKey(state, pressed);
    if (!result.handled) return;
    this.apply(field, state, result);
    this.consume(event);
  }

  /** Enter that nobody took goes down a line, as in Vim, instead of typing over the block cursor. */
  private readonly onUnhandledEnter = (event: KeyboardEvent): void => {
    const field = this.active;
    if (!field || event.target !== field || event.key !== "Enter" || event.defaultPrevented || event.isComposing || !isMultiline(field)) return;
    const state = this.current(field);
    if (types(state)) return;
    event.preventDefault();
    this.commit(field, pressKey(pressKey(state, "j").state, "^").state);
  };

  private readonly onBeforeInput = (event: InputEvent): void => {
    const field = this.active;
    if (!field || this.editing || event.target !== field || event.isComposing || !VIM_TYPING_INPUTS.includes(event.inputType)) return;
    if (!types(this.current(field))) event.preventDefault();
  };

  private readonly onInput = (event: Event): void => {
    const field = this.active;
    if (!field || this.editing || event.target !== field) return;
    const known = this.states.get(field) ?? this.current(field);
    const state = syncState(known, field.value, selectionOf(field).start, false);
    this.states.set(field, state);
    this.show(field, state);
    if (!types(state)) this.redrawSoon();
  };

  private readonly onFocusIn = (event: FocusEvent): void => this.focus(vimFieldOf(event.target));

  private readonly onFocusOut = (): void => this.blur();

  private readonly onPointerDown = (): void => {
    this.pointerDown = true;
  };

  private readonly onPointerUp = (): void => {
    setTimeout(() => {
      this.pointerDown = false;
      this.followSelection();
    });
  };

  private readonly onSelectionChange = (): void => this.followSelection();

  private followSelection(): void {
    const field = this.active;
    if (!field || this.editing || this.pointerDown || this.settling || this.queue || document.activeElement !== field) return;
    const known = this.states.get(field);
    if (known && types(known) && known.text === field.value) return;
    this.draw(field, this.synced(field));
  }

  /** The block cursor is no selection to copy, cut or paste over. */
  private readonly onClipboardEvent = (event: Event): void => {
    const field = this.active;
    if (!field || event.target !== field) return;
    const state = this.current(field);
    if (state.mode !== "normal") return;
    selectText(field, state.cursor, state.cursor);
    this.redrawSoon();
  };
}
