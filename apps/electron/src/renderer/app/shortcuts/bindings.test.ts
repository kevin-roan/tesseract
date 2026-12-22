import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../../shared/defaults";
import { matchStroke, resolveBindings, shortcutKeys, type KeymapSettings } from "./bindings";
import type { KeyInput } from "./match";
import { parseWhen, type KeyContextValues } from "./when";

const press = (key: string, modifiers: Partial<KeyInput> = {}): KeyInput => ({ key, code: "", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers });
const contexts = (values: Partial<KeyContextValues> = {}): KeyContextValues => ({ terminalFocus: false, textFocus: false, vimNormal: false, chatOpen: false, terminalOpen: false, ...values });
const settings = (patch: Partial<KeymapSettings> = {}): KeymapSettings => ({ ...DEFAULT_SETTINGS, ...patch });

describe("resolveBindings", () => {
  const resolved = resolveBindings(settings(), "linux");
  const first = (input: KeyInput) => matchStroke(resolved, 0, input);
  const after = (input: KeyInput, values = contexts()) => matchStroke(first(press("n", { ctrlKey: true })).filter((binding) => binding.test(values)), 1, input).map((binding) => binding.id);

  it("resolves the single strokes", () => {
    expect(first(press("k", { ctrlKey: true })).map((binding) => binding.id)).toEqual(["palette"]);
    expect(first(press("F5")).map((binding) => binding.id)).toEqual(["refresh"]);
    expect(first(press("=", { ctrlKey: true })).map((binding) => binding.id)).toEqual(["zoomIn"]);
  });

  it("follows the tmux keys after the prefix", () => {
    expect(after(press("p"))).toEqual(["shellOpen"]);
    expect(after(press("p", { ctrlKey: true }))).toEqual(["shellOpen"]);
    expect(after(press("P", { shiftKey: true }))).toEqual(["goProjects"]);
    expect(after(press("-"))).toEqual(["splitRight"]);
    expect(after(press("%", { shiftKey: true }))).toEqual(["splitRight"]);
    expect(after(press("v"))).toEqual(["splitDown"]);
    expect(after(press("h"))).toEqual(["paneLeft"]);
    expect(after(press("h", { ctrlKey: true }))).toEqual(["resizeLeft"]);
    expect(after(press("?", { shiftKey: true }))).toEqual(["keybindings"]);
    expect(after(press("3"))).toEqual(["chatJump3"]);
    expect(after(press("n"), contexts({ terminalFocus: true }))).toEqual(["terminalNext"]);
    expect(after(press("n", { ctrlKey: true }), contexts({ terminalFocus: true }))).toEqual(["sendPrefix"]);
    expect(after(press("n"))).toEqual(["chatNext"]);
  });

  it("gives every default a valid context, and no two the same keys in one", () => {
    for (const binding of resolved) expect(parseWhen(binding.when), binding.id).not.toBeNull();
    const samples = [contexts(), contexts({ terminalFocus: true, terminalOpen: true, chatOpen: true }), contexts({ textFocus: true, vimNormal: true, chatOpen: true }), contexts({ chatOpen: true })];
    for (const values of samples) {
      const owners = new Map<string, string>();
      for (const binding of resolved.filter((candidate) => candidate.test(values))) {
        const keys = binding.strokes.join(" ").toLowerCase();
        expect(owners.get(keys) ?? binding.id, keys).toBe(binding.id);
        owners.set(keys, binding.id);
      }
    }
  });

  it("replaces the defaults of a changed command and drops prefix bindings without a prefix", () => {
    const changed = settings({ keybindings: { palette: [{ keys: "Alt+P", when: "" }], refresh: [] }, keyPrefix: "" });
    const ids = resolveBindings(changed, "linux").map((binding) => binding.id);
    expect(ids.filter((id) => id === "palette")).toHaveLength(1);
    expect(ids).not.toContain("refresh");
    expect(ids).not.toContain("shellOpen");
    expect(shortcutKeys("palette", changed)).toBe("Alt+P");
    expect(shortcutKeys("shellOpen", settings())).toBe("Ctrl+N p");
  });
});

describe("parseWhen", () => {
  it("evaluates not, and, or and groups", () => {
    const condition = parseWhen("!terminalFocus && (chatOpen || vimNormal)")!;
    expect(condition(contexts({ chatOpen: true }))).toBe(true);
    expect(condition(contexts({ chatOpen: true, terminalFocus: true }))).toBe(false);
    expect(condition(contexts())).toBe(false);
    expect(parseWhen("")!(contexts())).toBe(true);
  });

  it("rejects unknown contexts and broken syntax", () => {
    for (const expression of ["nope", "chatOpen &&", "(chatOpen", "chatOpen vimNormal", "chatOpen & vimNormal"]) expect(parseWhen(expression), expression).toBeNull();
  });
});
