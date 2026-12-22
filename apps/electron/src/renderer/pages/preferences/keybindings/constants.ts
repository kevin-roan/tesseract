export const WHEN_PRESETS: readonly string[] = [
  "",
  "!terminalFocus",
  "terminalFocus",
  "chatOpen",
  "chatOpen && !terminalFocus",
  "chatOpen && !terminalFocus && !textFocus",
  "terminalOpen",
  "textFocus",
  "!textFocus",
  "vimNormal",
];

export const CUSTOM_WHEN = "custom";

export const NAMED_KEYS: ReadonlySet<string> = new Set([
  "enter",
  "tab",
  "backspace",
  "delete",
  "insert",
  "home",
  "end",
  "pageup",
  "pagedown",
  "escape",
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "contextmenu",
  "printscreen",
  "pause",
]);

export const FUNCTION_KEY = /^f([1-9]|1\d|2[0-4])$/;

export const KEYBINDINGS_JSON_WIDTH = 560;
export const KEYBINDINGS_JSON_ROWS = 14;
