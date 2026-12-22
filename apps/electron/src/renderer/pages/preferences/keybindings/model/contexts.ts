import { KEY_CONTEXTS, parseWhen, type KeyContextValues } from "../../../../app/shortcuts";

/** Every combination of contexts that can happen: only one element has the focus, and Vim runs in text fields. */
export const CONTEXT_STATES: readonly KeyContextValues[] = Array.from(
  { length: 2 ** KEY_CONTEXTS.length },
  (_, bits) => Object.fromEntries(KEY_CONTEXTS.map((context, index) => [context, (bits & (1 << index)) !== 0])) as KeyContextValues,
).filter((state) => !(state.terminalFocus && state.textFocus) && (!state.vimNormal || state.textFocus));

/** The states in which `when` holds; none when it does not parse. */
export function activeStates(when: string): ReadonlySet<KeyContextValues> {
  const test = parseWhen(when);
  return new Set(test ? CONTEXT_STATES.filter(test) : []);
}

export function impliesVimNormal(when: string): boolean {
  const states = [...activeStates(when)];
  return states.length > 0 && states.every((state) => state.vimNormal);
}
