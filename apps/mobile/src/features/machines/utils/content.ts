export const MACHINE_COPY = {
  sandboxBadge: "Sandbox",
  directLabel: "Direct access",
  withSandbox: "with sandbox",
  rename: "Rename",
  remove: "Remove",
  renameTitle: "Rename computer",
  renameLabel: "Name",
  save: "Save",
  removeTitle: (name: string) => `Remove ${name}?`,
  removeMessage: "The token is deleted from this device. The computer keeps running; pair again to reconnect.",
} as const;

export const NOTICE_COPY = {
  tokenTitle: "Token missing",
  tokenMessage: "This device no longer has the token for this computer. Pair it again.",
  pair: "Pair",
  retry: "Retry",
} as const;

export const MACHINE_TAB_COPY = {
  resources: "Resources",
  processes: "Processes",
  noProcesses: "Nothing is running.",
  failed: "Failed",
  uptime: "Uptime",
  builds: "Recent builds",
  runs: "Recent chats",
  identity: "Signed in as",
  identityMissingTitle: "Tailscale identity not exposed",
  identityMissing:
    "This computer doesn't share who you are on the tailnet, so your Tailscale profile can't be shown.",
  addComputer: "Add a computer",
  claudeAccounts: "Claude accounts",
  more: "More",
  files: "Files",
  issues: "Issues",
  analytics: "Analytics",
  activity: "Activity",
  devices: "Devices",
  sendFile: "Send file",
  display: "Display",
  settings: "Settings",
  stop: (name: string) => `Stop ${name}`,
} as const;

export const PROCESS_COPY = {
  open: (site: string) => `Open ${site}`,
  project: "Open project",
  fix: "Fix with AI",
  stop: "Stop",
} as const;

export const ACTIVITY_COPY = {
  title: "Activity",
  subtitle: "Builds, agent runs and processes",
  loading: "Loading activity…",
  empty: "No activity yet",
  emptyMessage: "Builds, agent runs and processes on this computer show up here.",
  askClaude: "Ask AI",
  retry: "Retry",
} as const;

export const RUNTIME_MODE_COPY = {
  sandbox: "Sandbox",
  host: "Host",
  label: "Where this project runs",
  missing: (side: string) => `This project is not on the ${side.toLowerCase()} yet`,
  unsynced: (count: number) => `${count} ${count === 1 ? "file" : "files"} not synced to the host`,
} as const;
