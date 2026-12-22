import type { KeyBinding, KeybindingOverrides } from "../../../../../shared/keybindings";
import type { Platform } from "../../../../../shared/runtime";
import { isShortcutId, parseWhen, type ShortcutId } from "../../../../app/shortcuts";
import { JSON_ERRORS as J, KEY_ERRORS } from "../labels";
import { commandKeysError, splitStrokes } from "./keys";
import { withBindings } from "./overrides";

export type ParsedOverrides = { overrides: KeybindingOverrides; errors: readonly [] } | { overrides: null; errors: readonly string[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function readJson(text: string): { value: unknown } | { error: string } {
  if (text.trim() === "") return { value: {} };
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    return { error: J.syntax(error instanceof Error ? error.message : String(error)) };
  }
}

function readBinding(id: ShortcutId, value: unknown, position: number): KeyBinding | string[] {
  const shaped = isRecord(value) && Object.keys(value).every((key) => key === "keys" || key === "when");
  if (!shaped || typeof value.keys !== "string" || (value.when !== undefined && typeof value.when !== "string")) return [J.binding(id, position)];
  const when = (value.when ?? "").trim();
  const problems = [commandKeysError(id, value.keys), parseWhen(when) ? null : `${KEY_ERRORS.when} “${when}”`].filter((problem) => problem !== null);
  return problems.length > 0 ? problems.map((problem) => J.invalid(id, position, problem)) : { keys: splitStrokes(value.keys).join(" "), when };
}

export function parseOverridesJson(text: string, platform: Platform): ParsedOverrides {
  const json = readJson(text);
  if ("error" in json) return { overrides: null, errors: [json.error] };
  if (!isRecord(json.value)) return { overrides: null, errors: [J.shape] };
  const errors: string[] = [];
  let overrides: KeybindingOverrides = {};
  for (const [id, list] of Object.entries(json.value)) {
    if (!isShortcutId(id)) errors.push(J.command(id));
    else if (!Array.isArray(list)) errors.push(J.list(id));
    else {
      const bindings = list.map((value, index) => readBinding(id, value, index + 1));
      errors.push(...bindings.filter((binding) => Array.isArray(binding)).flat());
      overrides = withBindings(overrides, id, bindings.filter((binding): binding is KeyBinding => !Array.isArray(binding)), platform);
    }
  }
  return errors.length > 0 ? { overrides: null, errors } : { overrides, errors: [] };
}

export const formatOverridesJson = (overrides: KeybindingOverrides): string => JSON.stringify(overrides, null, 2);
