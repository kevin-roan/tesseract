import { describe, expect, it } from "vitest";
import { LAYOUT } from "../constants";
import type { KeyEvent } from "../types";
import {
  applyAutocomplete,
  composerLineInfo,
  createComposerState,
  detectTrigger,
  handleComposerKey,
  insertComposerText,
  resetComposerText,
  setComposerText,
  setComposerVimMode,
} from "./use-composer";

function key(overrides: Partial<KeyEvent> & { name: string }): KeyEvent {
  return {
    raw: overrides.raw ?? (overrides.name.length === 1 ? overrides.name : ""),
    name: overrides.name,
    ctrl: overrides.ctrl ?? false,
    alt: overrides.alt ?? false,
    shift: overrides.shift ?? false,
    meta: overrides.meta ?? false,
    paste: overrides.paste,
    mouse: overrides.mouse,
  };
}

function typeText(startState: ReturnType<typeof createComposerState>, text: string, opts: { vimEscape?: string; now?: number; keyLeader?: string } = {}) {
  let state = startState;
  const vimEscape = opts.vimEscape ?? "jk";
  const baseNow = opts.now ?? 1_000;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charAt(i);
    state = handleComposerKey(state, key({ name: ch === " " ? "space" : ch, raw: ch }), {
      vimEscape,
      now: baseNow + i * 20,
      keyLeader: opts.keyLeader,
    }).state;
  }
  return state;
}

describe("use-composer", () => {
  it("inserts, deletes, moves cursor, and undoes edits", () => {
    let state = createComposerState(false);
    state = typeText(state, "hello");
    expect(state.text).toBe("hello");
    expect(state.cursor).toBe(5);

    state = handleComposerKey(state, key({ name: "left" }), { vimEscape: "jk" }).state;
    state = handleComposerKey(state, key({ name: "left" }), { vimEscape: "jk" }).state;
    state = handleComposerKey(state, key({ name: "backspace" }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("helo");
    expect(state.cursor).toBe(2);

    state = handleComposerKey(state, key({ name: "delete" }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("heo");

    state = handleComposerKey(state, key({ name: "a", ctrl: true }), { vimEscape: "jk" }).state;
    expect(state.cursor).toBe(0);
    state = handleComposerKey(state, key({ name: "e", ctrl: true }), { vimEscape: "jk" }).state;
    expect(state.cursor).toBe(3);

    state = insertComposerText(state, " world");
    state = handleComposerKey(state, key({ name: "w", ctrl: true }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("heo ");

    state = handleComposerKey(state, key({ name: "u", ctrl: true }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("");

    state = setComposerText(state, "abcdef", 2);
    state = handleComposerKey(state, key({ name: "k", ctrl: true }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("ab");
  });

  it("handles multiline newlines, vertical cursor move, history, and bracketed paste", () => {
    let state = createComposerState(false);
    state = resetComposerText(setComposerText(state, "first prompt"), true);
    state = resetComposerText(setComposerText(state, "second prompt"), true);
    expect(state.history).toEqual(["first prompt", "second prompt"]);

    state = setComposerText(state, "draft");
    state = handleComposerKey(state, key({ name: "up" }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("second prompt");
    state = handleComposerKey(state, key({ name: "up" }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("first prompt");
    state = handleComposerKey(state, key({ name: "down" }), { vimEscape: "jk" }).state;
    state = handleComposerKey(state, key({ name: "down" }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("draft");

    state = setComposerText(state, "line1");
    state = handleComposerKey(state, key({ name: "return", shift: true }), { vimEscape: "jk" }).state;
    state = insertComposerText(state, "line2");
    expect(composerLineInfo(state)).toEqual({ lines: ["line1", "line2"], row: 1, col: 5 });

    state = handleComposerKey(state, key({ name: "up" }), { vimEscape: "jk" }).state;
    expect(composerLineInfo(state)).toEqual({ lines: ["line1", "line2"], row: 0, col: 5 });

    const pasted = handleComposerKey(state, key({ name: "", raw: "", paste: "foo\nbar" }), { vimEscape: "jk" });
    expect(pasted.action).toBeUndefined();
    expect(pasted.handled).toBe(true);
    expect(pasted.state.text).toContain("foo\nbar");
  });

  it("supports Vim normal/insert modes, jk escape timeout, dd/u, and Space leader", () => {
    let state = createComposerState(true);
    expect(state.mode).toBe("normal");

    const leaderRes = handleComposerKey(state, key({ name: "space", raw: " " }), {
      vimEscape: "jk",
      keyLeader: "Space",
    });
    expect(leaderRes.action).toBe("leader");
    expect(leaderRes.handled).toBe(true);

    const ggEmpty = handleComposerKey(
      handleComposerKey(state, key({ name: "g", raw: "g" }), { vimEscape: "jk" }).state,
      key({ name: "g", raw: "g" }),
      { vimEscape: "jk" },
    );
    expect(ggEmpty.handled).toBe(false);

    state = handleComposerKey(state, key({ name: "i", raw: "i" }), { vimEscape: "jk" }).state;
    expect(state.mode).toBe("insert");
    state = typeText(state, "hello", { now: 1_000 });
    state = handleComposerKey(state, key({ name: "j", raw: "j" }), { vimEscape: "jk", now: 1_200 }).state;
    state = handleComposerKey(state, key({ name: "k", raw: "k" }), { vimEscape: "jk", now: 1_200 + LAYOUT.vimEscapeTimeoutMs + 50 }).state;
    expect(state.mode).toBe("insert");
    expect(state.text).toBe("hellojk");

    state = handleComposerKey(state, key({ name: "j", raw: "j" }), { vimEscape: "jk", now: 2_000 }).state;
    state = handleComposerKey(state, key({ name: "k", raw: "k" }), { vimEscape: "jk", now: 2_100 }).state;
    expect(state.mode).toBe("normal");
    expect(state.text).toBe("hellojk");

    state = handleComposerKey(state, key({ name: "0", raw: "0" }), { vimEscape: "jk" }).state;
    expect(state.cursor).toBe(0);
    state = handleComposerKey(state, key({ name: "$", raw: "$" }), { vimEscape: "jk" }).state;
    expect(state.cursor).toBe(state.text.length);

    state = handleComposerKey(state, key({ name: "d", raw: "d" }), { vimEscape: "jk" }).state;
    state = handleComposerKey(state, key({ name: "d", raw: "d" }), { vimEscape: "jk" }).state;
    expect(state.text).toBe("");

    const undone = handleComposerKey(state, key({ name: "u", raw: "u" }), { vimEscape: "jk" });
    expect(undone.action).toBe("undo");
    expect(undone.state.text).toBe("hellojk");

    const toggled = setComposerVimMode(undone.state, false);
    expect(toggled.vimMode).toBe(false);
    expect(toggled.mode).toBe("insert");
  });

  it("detects /command and @file triggers and applies autocomplete cleanly", () => {
    const slashState = setComposerText(createComposerState(false), "/mo");
    expect(detectTrigger(slashState)).toEqual({ kind: "slash", query: "mo", start: 0, end: 3 });
    const slashApplied = applyAutocomplete(slashState, {
      id: "cmd:model",
      label: "/model",
      detail: "Select model",
      insert: "/model",
      kind: "slash",
    });
    expect(slashApplied.text).toBe("/model");
    expect(slashApplied.cursor).toBe(6);

    const fileState = setComposerText(createComposerState(false), "check @apps/mob");
    expect(detectTrigger(fileState)).toEqual({ kind: "file", query: "apps/mob", start: 6, end: 15 });
    const fileApplied = applyAutocomplete(fileState, {
      id: "file:1",
      label: "apps/mobile/App.tsx",
      detail: "file",
      insert: "@apps/mobile/App.tsx",
      kind: "file",
    });
    expect(fileApplied.text).toBe("check @apps/mobile/App.tsx ");
    expect(detectTrigger(fileApplied)).toBeNull();
  });
});
