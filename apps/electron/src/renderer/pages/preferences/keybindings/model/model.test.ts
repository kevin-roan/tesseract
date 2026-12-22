import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../../../../shared/defaults";
import type { KeybindingOverrides } from "../../../../../shared/keybindings";
import { SHORTCUT_ORDER, SHORTCUTS, type ShortcutId } from "../../../../app/shortcuts";
import { CONTEXT_STATES, impliesVimNormal } from "./contexts";
import { conflictText } from "./conflict-text";
import { formatOverridesJson, parseOverridesJson } from "./json";
import { canonicalKeys, commandKeysError, keysError, leaderError, prefixError, withSequenceTokens } from "./keys";
import { putBinding, removeBinding, resetCommand, withBindings } from "./overrides";
import { groupRows, keybindingRows } from "./rows";
import { whenChoices } from "./when";

const settings = (keybindings: KeybindingOverrides = {}, patch = {}) => ({ ...DEFAULT_SETTINGS, keybindings, ...patch });
const rows = (keybindings: KeybindingOverrides = {}, patch = {}) => keybindingRows(settings(keybindings, patch), "linux");
const rowOf = (id: ShortcutId, keybindings: KeybindingOverrides = {}, patch = {}) => rows(keybindings, patch).filter((row) => row.id === id);
const found = (query: string, keybindings: KeybindingOverrides = {}) =>
  groupRows(rows(keybindings), query).flatMap((group) => group.rows.map((row) => `${row.id} ${row.binding?.keys ?? "-"}`));

describe("rows", () => {
  it("lists every default binding, and one row for an unassigned command", () => {
    expect(rowOf("palette").map((row) => row.binding?.keys)).toEqual(["CmdOrCtrl+K", "Prefix :", "Prefix Space", "Leader f f"]);
    expect(rowOf("palette").map((row) => row.shown)).toEqual(["CmdOrCtrl+K", "Ctrl+N :", "Ctrl+N Space", "Space f f"]);
    expect(rowOf("goIssues")).toMatchObject([{ index: null, binding: null, shown: "" }]);
    expect(new Set(rows().map((row) => row.id)).size).toBe(SHORTCUT_ORDER.length);
    expect(new Set(rows().map((row) => row.key)).size).toBe(rows().length);
  });

  it("marks changed commands and keys that need a prefix that is off", () => {
    expect(rows().some((row) => row.changed)).toBe(false);
    expect(rowOf("back", { back: [] })).toMatchObject([{ changed: true, binding: null }]);
    expect(rowOf("goChats", {}, { keyPrefix: "" })).toMatchObject([{ inactive: true, shown: "Prefix s" }]);
  });
});

describe("search", () => {
  it("finds titles, ids and contexts", () => {
    expect(found("sidebar")).toEqual(["toggleSidebar CmdOrCtrl+B", "toggleSidebar Prefix b", "toggleSidebar Leader e"]);
    expect(found("goissues")).toEqual(["goIssues -"]);
    expect(found("palette vimnormal")).toEqual(["palette Leader f f"]);
    expect(found("unassigned back", { back: [] })).toEqual(["back -"]);
    expect(found("")).toHaveLength(rows().length);
    expect(found("nothing at all")).toEqual([]);
  });

  it("finds keys as displayed and as typed", () => {
    expect(found("ctrl k")).toEqual(["palette CmdOrCtrl+K", "resizeUp Prefix Ctrl+K"]);
    expect(found("Ctrl+K")).toEqual(found("ctrl k"));
    expect(found("cmdorctrl+b")).toEqual(["toggleSidebar CmdOrCtrl+B"]);
    expect(found("prefix p")).toEqual(["shellOpen Prefix p", "sendPrefix Prefix Prefix"]);
    expect(found("ctrl n p")).toEqual(["shellOpen Prefix p"]);
    expect(found("ctrl sh")).toContain("newConversation CmdOrCtrl+Shift+N");
    expect(found("%")).toEqual(["splitRight Prefix %"]);
  });
});

describe("contexts", () => {
  it("leaves out combinations that cannot happen", () => {
    expect(CONTEXT_STATES).toHaveLength(16);
    expect(impliesVimNormal("chatOpen && vimNormal")).toBe(true);
    expect(impliesVimNormal("chatOpen || vimNormal")).toBe(false);
    expect(impliesVimNormal("vimNormal && terminalFocus")).toBe(false);
  });
});

describe("conflicts", () => {
  const conflicts = (id: ShortcutId, keybindings: KeybindingOverrides, patch = {}) => rowOf(id, keybindings, patch)[0]?.conflicts;

  it("reports none for the defaults", () => {
    expect(rows().filter((row) => conflictText(row.conflicts)).map((row) => `${row.id} ${conflictText(row.conflicts)}`)).toEqual([]);
  });

  it("names commands on the same keys, however they are written", () => {
    expect(conflicts("goIssues", { goIssues: [{ keys: "ctrl+k", when: "" }] })).toEqual({ same: ["palette"], overlap: [] });
    expect(conflicts("palette", { goIssues: [{ keys: "ctrl+k", when: "" }] })).toEqual({ same: ["goIssues"], overlap: [] });
    expect(conflicts("goIssues", { goIssues: [{ keys: "Ctrl+N Shift+%", when: "" }] })).toEqual({ same: ["splitRight"], overlap: [] });
  });

  it("reports keys that start other keys", () => {
    expect(conflicts("goIssues", { goIssues: [{ keys: "Prefix g x", when: "" }] })).toEqual({ same: [], overlap: ["chatDiff"] });
    expect(conflicts("chatDiff", { goIssues: [{ keys: "Prefix g x", when: "" }] })).toEqual({ same: [], overlap: ["goIssues"] });
  });

  it("ignores commands whose contexts never meet", () => {
    expect(conflicts("goIssues", { goIssues: [{ keys: "Ctrl+K", when: "terminalFocus" }] })).toEqual({ same: [], overlap: [] });
    expect(conflicts("goIssues", { goIssues: [{ keys: "Shift+L", when: "terminalFocus" }] })).toEqual({ same: [], overlap: [] });
    expect(conflicts("goIssues", { goIssues: [{ keys: "Shift+L", when: "!textFocus" }] })).toEqual({ same: [], overlap: [] });
    expect(conflicts("goIssues", { goIssues: [{ keys: "Shift+L", when: "chatOpen" }] })).toEqual({ same: ["chatNext"], overlap: [] });
  });

  it("follows the prefix", () => {
    expect(conflicts("goIssues", { goIssues: [{ keys: "Ctrl+B s", when: "" }] })?.same).toEqual([]);
    expect(conflicts("goIssues", { goIssues: [{ keys: "Ctrl+B s", when: "" }] }, { keyPrefix: "Ctrl+B" })?.same).toEqual(["goChats"]);
  });
});

describe("overrides", () => {
  it("replaces one binding of a command and keeps the others", () => {
    const next = putBinding(settings(), "splitDown", 0, { keys: "Prefix -", when: "" }, "linux");
    expect(next).toEqual({ splitDown: [{ keys: "Prefix -", when: "" }, { keys: "Leader s h", when: "vimNormal" }] });
  });

  it("adds, removes and unassigns", () => {
    const added = putBinding(settings(), "back", null, { keys: "Alt+Left", when: "" }, "linux");
    expect(added.back?.map((binding) => binding.keys)).toEqual(["CmdOrCtrl+[", "Alt+Left"]);
    expect(removeBinding(settings(), "back", 0, "linux")).toEqual({ back: [] });
  });

  it("drops an entry that equals the defaults, and duplicates", () => {
    expect(putBinding(settings({ back: [] }), "back", null, { keys: "Ctrl+[", when: "!terminalFocus" }, "linux")).toEqual({});
    expect(putBinding(settings(), "back", null, { keys: "Ctrl+[", when: "!terminalFocus" }, "linux")).toEqual({});
    expect(withBindings({ back: [], forward: [] }, "back", [{ keys: "CmdOrCtrl+[", when: "!terminalFocus" }], "linux")).toEqual({ forward: [] });
    expect(withBindings({ goIssues: [{ keys: "F2", when: "" }] }, "goIssues", [], "linux")).toEqual({});
    expect(resetCommand({ back: [], forward: [] }, "back")).toEqual({ forward: [] });
  });
});

describe("keys", () => {
  it("accepts every default", () => {
    for (const id of SHORTCUT_ORDER) for (const { keys } of SHORTCUTS[id].bindings) expect([keys, keysError(keys)]).toEqual([keys, null]);
  });

  it("explains invalid keys", () => {
    expect(keysError("")).toMatch(/at least one key/);
    expect(keysError("Ctrl+")).toMatch(/has no key/);
    expect(keysError("Ctrl+a+b")).toMatch(/more than one key/);
    expect(keysError("Prefix Ctlr+K")).toMatch(/more than one key/);
    expect(keysError("Ctrl+Foo")).toBe("Unknown key “Foo”");
    expect(keysError("constructor")).toBe("Unknown key “constructor”");
    expect(commandKeysError("voiceDictate", "Prefix v")).not.toBeNull();
    expect(commandKeysError("voiceDictate", "Alt+V")).toBeNull();
    expect(keysError("F12 Ctrl++ Escape PageUp")).toBeNull();
  });

  it("limits the prefix and the leader to one key", () => {
    expect(prefixError("Ctrl+B")).toBeNull();
    expect(prefixError("F1")).toBeNull();
    expect(prefixError("b")).toMatch(/typing/);
    expect(prefixError("Ctrl+B x")).toMatch(/single/);
    expect(prefixError("Prefix")).toMatch(/cannot be used/);
    expect(leaderError(",")).toBeNull();
    expect(leaderError("Space f")).toMatch(/single/);
  });

  it("compares keys by what they press", () => {
    expect(canonicalKeys("CmdOrCtrl+K", "linux")).toBe(canonicalKeys("control+k", "linux"));
    expect(canonicalKeys("CmdOrCtrl+K", "darwin")).not.toBe(canonicalKeys("Ctrl+K", "darwin"));
    expect(canonicalKeys("Shift+?", "linux")).toBe(canonicalKeys("?", "linux"));
    expect(canonicalKeys("Shift+P", "linux")).not.toBe(canonicalKeys("p", "linux"));
    expect(canonicalKeys("Esc", "linux")).toBe(canonicalKeys("Escape", "linux"));
  });

  it("stores the prefix and the leader by name", () => {
    expect(withSequenceTokens("Ctrl+N p", "", DEFAULT_SETTINGS, "linux")).toBe("Prefix p");
    expect(withSequenceTokens("Ctrl+N Ctrl+N", "terminalFocus", DEFAULT_SETTINGS, "linux")).toBe("Prefix Prefix");
    expect(withSequenceTokens("Space f f", "vimNormal", DEFAULT_SETTINGS, "linux")).toBe("Leader f f");
    expect(withSequenceTokens("Space f f", "", DEFAULT_SETTINGS, "linux")).toBe("Space f f");
    expect(withSequenceTokens("Ctrl+N p", "", { ...DEFAULT_SETTINGS, keyPrefix: "" }, "linux")).toBe("Ctrl+N p");
  });
});

describe("JSON", () => {
  const errors = (value: unknown) => parseOverridesJson(typeof value === "string" ? value : JSON.stringify(value), "linux").errors;

  it("reads what it writes and drops defaults", () => {
    const overrides = { back: [], forward: [{ keys: "Alt+Right", when: "chatOpen" }] };
    expect(parseOverridesJson(formatOverridesJson(overrides), "linux")).toEqual({ overrides, errors: [] });
    expect(parseOverridesJson('{"back":[{"keys":"Ctrl+[","when":"!terminalFocus"}]}', "linux").overrides).toEqual({});
    expect(parseOverridesJson("", "linux").overrides).toEqual({});
  });

  it("reports every problem", () => {
    expect(errors("{")[0]).toMatch(/^Invalid JSON/);
    expect(errors([])).toEqual(["The top level must be an object of command ids"]);
    expect(errors({ nope: [], back: "Ctrl+K", forward: [{ key: "x" }, { keys: "Ctrl+Foo", when: "bogus" }] })).toEqual([
      "Unknown command “nope”",
      "back: expected a list of keybindings",
      'forward #1: expected { "keys": "…", "when": "…" }',
      "forward #2: Unknown key “Foo”",
      "forward #2: Not a valid expression “bogus”",
    ]);
  });
});

describe("when", () => {
  it("offers the current expression with the presets", () => {
    expect(whenChoices("chatOpen || terminalOpen")[0]).toBe("chatOpen || terminalOpen");
    expect(whenChoices("vimNormal").filter((when) => when === "vimNormal")).toHaveLength(1);
  });
});
