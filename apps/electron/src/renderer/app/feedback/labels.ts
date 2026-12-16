export const FEEDBACK_LABELS = {
  connected: (name: string) => `Connected to ${name}`,
  directNotice: "Claude now works directly on the files on this computer, with no isolation.",
  switchBack: "Switch back to sandbox",
  dismiss: "Dismiss",
  switchBackFailed: (error: string) => `Couldn't switch back: ${error}`,
  connectedFallback: "Connected",
} as const;
