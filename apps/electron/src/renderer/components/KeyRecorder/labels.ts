export const KEY_RECORDER_LABELS = {
  prompt: "Press keys…",
  surface: (label: string) => `Record keys: ${label}`,
  text: (label: string) => `Keys as text: ${label}`,
  hint: "Enter saves · Esc cancels · Backspace undoes",
  textHint: "For example Ctrl+Shift+K or Prefix g",
  save: "Save keys",
  cancel: "Cancel",
  type: "Type the keys",
} as const;
