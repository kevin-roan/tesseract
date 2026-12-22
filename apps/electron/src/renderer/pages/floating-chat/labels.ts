export const FLOATING_CHAT_LABELS = {
  minimize: "Minimize",
  expand: "Open in Tesseract",
  placeholder: "Ask anything. @ files, $ skills, / commands",
  send: "Send",
  sendToMain: "Send to Tesseract",
  runs: "Sent from here",
  settle: "Settle",
  settleRun: (title: string) => `Settle ${title}`,
  needsYou: "Needs you",
} as const;

export const CAPSULE_LABELS = {
  chat: "Chat",
  draft: "Draft",
  waiting: "Your turn",
  task: "task",
  move: "Drag to move",
  openHint: "Open the floating chat",
  open: (value: string) => `Open the floating chat, ${value}`,
} as const;
