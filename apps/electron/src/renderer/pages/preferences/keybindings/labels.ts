import { KEY_CONTEXTS } from "../../../app/shortcuts";

export const KEYBINDINGS_LABELS = {
  title: "Keybindings",
  search: "Search keybindings",
  toolbar: "Keybinding actions",
  add: "Add keybinding",
  editJson: "Edit as JSON",
  resetAll: "Reset all",
  empty: "No keybindings match",
  emptyMessage: "Search for a command, its keys such as “ctrl k”, or a context.",
  saveFailed: "Could not save the keybindings",

  vimGroup: "Vim mode",
  vimSwitch: "Vim keys in text fields",
  vimSwitchDetail: "Normal, insert and visual mode in every text field",
  vimEscape: "Leave insert mode",
  vimEscapeDetail: "2 or 3 characters typed quickly, like jk. Empty for Esc only.",
  vimEscapeError: "Use 2 or 3 characters without spaces, or leave it empty.",
  leader: "Leader key",
  leaderDetail: "Starts the Leader keybindings in normal mode",

  prefixGroup: "Prefix key",
  prefix: "Prefix",
  prefixDetail: "Works like the tmux prefix: press it, let go, then press the next key.",
  off: "Off",
  turnOff: (name: string) => `Turn off ${name}`,
  reset: (name: string) => `Reset ${name} to the default`,
  record: (name: string, keys: string) => `${name}: ${keys}. Change keys`,
  type: (name: string) => `Type the keys of ${name}`,

  when: "When",
  always: "Always",
  whenAction: (title: string, when: string) => `${title}, when ${when}. Change`,
  whenEdit: (title: string) => `When expression: ${title}`,
  whenPlaceholder: "chatOpen && !terminalFocus",
  whenHint: `Combine ${KEY_CONTEXTS.join(", ")} with ! && || ( )`,
  custom: "Custom…",
  unassigned: "Unassigned",
  changed: "Changed",
  prefixOff: "Inactive while the prefix key is off",
  actions: (title: string) => `Actions for ${title}`,
  changeKeys: "Change keys",
  typeKeys: "Type keys…",
  addAnother: "Add another keybinding",
  resetCommand: "Reset to default",
  remove: "Remove",

  resetHeading: "Reset all keybindings?",
  resetBody: "Every command, the prefix, the leader and the insert mode escape go back to their defaults. Vim mode stays as it is.",
  cancel: "Cancel",

  command: "Command",
  commandPlaceholder: "Search commands",
  noCommand: "No command matches",
  keys: "Keys",
  recordKeys: "Record keys…",

  jsonTitle: "Keybindings JSON",
  jsonSubtitle: "Only the commands you changed. Each one replaces its defaults; an empty list leaves it unassigned.",
  jsonField: "Keybinding overrides",
  jsonPlaceholder: '{\n  "palette": [{ "keys": "Ctrl+K", "when": "!terminalFocus" }]\n}',
  save: "Save",
} as const;

export const KEY_ERRORS = {
  empty: "Enter at least one key",
  noKey: (stroke: string) => `“${stroke}” has no key`,
  manyKeys: (stroke: string) => `“${stroke}” has more than one key; separate the strokes with a space`,
  unknown: (key: string) => `Unknown key “${key}”`,
  single: "Use a single key press",
  modifier: "Use Ctrl, Alt, Super or a function key, so that it does not get in the way of typing",
  token: "Prefix and Leader cannot be used here",
  when: "Not a valid expression",
} as const;

export const JSON_ERRORS = {
  syntax: (detail: string) => `Invalid JSON: ${detail}`,
  shape: "The top level must be an object of command ids",
  command: (id: string) => `Unknown command “${id}”`,
  list: (id: string) => `${id}: expected a list of keybindings`,
  binding: (id: string, position: number) => `${id} #${position}: expected { "keys": "…", "when": "…" }`,
  invalid: (id: string, position: number, detail: string) => `${id} #${position}: ${detail}`,
} as const;

const quoted = (titles: readonly string[]) => titles.map((title) => `“${title}”`).join(", ");
export const CONFLICT_LABELS = {
  same: (titles: readonly string[]) => `Same keys as ${quoted(titles)}`,
  overlap: (titles: readonly string[]) => `Starts with the same keys as ${quoted(titles)}`,
} as const;
