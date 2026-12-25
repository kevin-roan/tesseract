import type { ConnectionStatus } from "../../app/connection";
import type { HistoryRange, LimitKey, SeriesId } from "./constants";

export const OVERVIEW_LABELS = {
  title: "Overview",
  fallbackTitle: "Tesseract",
  refresh: "Refresh",
  rename: "Rename this Tesseract",
  separator: " · ",
} as const;

export const META_LABELS = {
  uptime: (uptime: string) => `up ${uptime}`,
  version: (version: string) => `v${version}`,
} as const;

export const RESOURCE_LABELS = {
  cpu: "CPU load",
  cpuUnit: "load avg",
  cpuCaption: (cores: number, load5: string, load15: string) => `${cores} cores · 5m ${load5} · 15m ${load15}`,
  memory: "Memory",
  memoryCaption: (total: string) => `of ${total}`,
  disk: "Disk",
  diskCaption: (total: string, path: string) => `of ${total} · ${path}`,
  uptime: "Uptime",
  uptimeCaption: (started: string) => `since ${started}`,
} as const;

export const COUNT_LABELS = {
  projects: "Projects",
  runningProcesses: "Running processes",
  activeBuilds: "Active builds",
  terminals: "Terminals",
  agentRuns: "Claude runs",
} as const;

export const SECTION_LABELS = {
  resources: "Resources",
  activity: "Activity",
  display: "Display",
  tools: "Toolchain",
  toolsEmpty: "The controller reported no tools.",
} as const;

export const PLAN_LIMIT_LABELS = {
  title: "Claude plan usage",
  windows: { session: "5-hour session", weekly: "Weekly", weeklyOpus: "Weekly Opus", weeklySonnet: "Weekly Sonnet" } satisfies Record<LimitKey, string>,
  loading: "Loading usage…",
  none: "No usage reported for this account",
  notStarted: "Starts with your next message",
  resetsNow: "Resets now",
  resetsIn: (duration: string) => `Resets in ${duration}`,
} as const;

export const DISPLAY_LABELS = {
  display: "X display",
  resolution: "Resolution",
  vnc: "VNC",
  available: "Available",
  unavailable: "Unavailable",
  resolutionValue: (width: number, height: number) => `${width}×${height}`,
  displayValue: (display: string, state: string) => `${display} · ${state}`,
  vncValue: (port: number, state: string) => `Port ${port} · ${state}`,
  unknown: "—",
  missing: "not installed",
} as const;

export interface EmptyTemplate {
  title: string;
  message: string | ((error: string) => string);
  primary: string | null;
  secondary: string | null;
}

export const EMPTY_LABELS: Record<Exclude<ConnectionStatus, "online">, EmptyTemplate> = {
  unconfigured: {
    title: "Connect to a machine",
    message: "Pair a machine with its link, or enter its URL and token.",
    primary: "Discover",
    secondary: "Preferences",
  },
  discovering: { title: "Connecting…", message: "Looking for a running controller.", primary: null, secondary: null },
  connecting: { title: "Connecting…", message: "Waiting for the controller to answer.", primary: null, secondary: null },
  offline: { title: "Machine unreachable", message: (error) => error, primary: "Retry", secondary: "Preferences" },
  unauthorized: {
    title: "Token rejected",
    message: "The controller refused the saved token. Rediscover it or paste a fresh one.",
    primary: "Rediscover",
    secondary: "Preferences",
  },
  incompatible: { title: "Version mismatch", message: (error) => error, primary: "Preferences", secondary: null },
};

export const ATTENTION_LABELS = {
  title: "Claude needs you",
  message: (count: string) => `${count} waiting for input or permission.`,
  session: "session",
  action: "Open Inbox",
} as const;

export const HISTORY_LABELS = {
  title: "Resource history",
  subtitle: "Share of capacity over time · CPU is load average per core",
  ranges: "Time range",
  collecting: "Collecting data…",
  now: "now",
  missing: "—",
  threshold: (value: string) => `${value} warning`,
  stats: (average: string, peak: string) => `avg ${average} · peak ${peak}`,
  statsEmpty: "No samples in range",
} as const;

export const RANGE_LABELS: Record<HistoryRange, string> = {
  "5m": "5 min",
  "15m": "15 min",
  "1h": "1 h",
};

export const SERIES_LABELS: Record<SeriesId, string> = {
  load1: "CPU load",
  memory: "Memory",
  disk: "Disk",
  load5: "5m load",
  load15: "15m load",
};

export const FORMAT_LABELS = {
  seconds: (n: number) => `${n}s`,
  minutes: (n: number) => `${n}m`,
  hours: (h: number, m: number) => (m ? `${h}h ${m}m` : `${h}h`),
  days: (d: number, h: number) => (h ? `${d}d ${h}h` : `${d}d`),
  justNow: "just now",
  minutesAgo: (n: number) => `${n}m ago`,
  hoursAgo: (n: number) => `${n}h ago`,
  daysAgo: (n: number) => `${n}d ago`,
  percent: (n: number) => `${n}%`,
} as const;

export const HOST_OVERVIEW_LABELS = {
  title: "This computer",
  controller: "Host controller",
  status: "Status",
  address: "Address",
  tailscale: "Tailscale",
  tailscaleSignedIn: (user: string) => `Signed in as ${user}`,
  tailscaleOff: "Not running: phones can't reach this computer yet",
  tailscaleStarting: "Starting…",
  localOnly: "Only this computer (127.0.0.1)",
  unknown: "—",
  pair: "Pair a phone",
  phones: "Paired phones",
  phonesEmpty: "No phones yet. Pair one with the QR code, or sign in on the phone with the same Tailscale account.",
  phonesUnavailable: "The controller didn't list its phones.",
  lastUsed: (when: string) => `last used ${when}`,
  pairedAt: (when: string) => `paired ${when}`,
  claude: "Claude accounts",
  claudeEmpty: "No Claude Code login found on this computer.",
  claudeManage: "Manage",
  login: { "signed-in": "Signed in", missing: "Not signed in", invalid: "Login expired", keychain: "In the keychain" },
  recent: "Recent chats",
  recentEmpty: "Your Claude Code chats show up here by themselves, grouped by project.",
  running: (count: number) => `${count} running`,
  noProject: "No project",
} as const;

export const CHATS_LABELS = {
  range: "Chat history",
  ranges: { recent: "Last 30 days", all: "All chats" },
  olderTitle: "No chats in the last 30 days",
  olderMessage: "Choose All chats to see older ones.",
  title: "Chats",
  search: "Search chats",
  views: { chats: "Chats", projects: "Projects" },
  statuses: { active: "Active", running: "Running", attention: "Needs you", finished: "Finished", archived: "Archived" },
  groupings: { date: "Date", project: "Project", status: "Status" },
  groupBy: "Group by",
  allProjects: "All projects",
  project: "Project",
  noProject: "No project",
  clear: "Clear filters",
  newChat: "New chat",
  count: (n: number) => (n === 1 ? "1 chat" : `${n} chats`),
  projectCount: (n: number) => (n === 1 ? "1 project" : `${n} projects`),
  dates: { running: "Running now", today: "Today", yesterday: "Yesterday", week: "This week", month: "This month", older: "Older" },
  followUp: "follow-up",
  needsYou: "Needs you",
  unseen: "New result",
  retry: "Retry",
  retrying: "Retrying chat",
  archive: "Archive",
  unarchive: "Restore",
  open: "Open",
  showChats: "Show chats",
  openProject: "Open project",
  projectChats: (n: number) => (n === 1 ? "1 chat" : `${n} chats`),
  projectRunning: (n: number) => `${n} running`,
  projectAttention: (n: number) => `${n} need you`,
  neverUsed: "No chats yet",
  emptyTitle: "No chats yet",
  emptyMessage: "Start a chat with Claude, or run Claude Code in a project. Chats show up here by themselves.",
  noMatchTitle: "Nothing matches",
  noMatchMessage: "No chats match these filters.",
  archivedEmptyTitle: "Archive is empty",
  archivedEmptyMessage: "Archived chats show up here.",
  projectsEmptyTitle: "No projects",
  projectsEmptyMessage: "Add a project to see its chats here.",
  toolbar: "Chat filters",
  view: "View",
  status: "Status",
  list: "Chats",
  projectList: "Projects",
  loading: "Loading chats",
  confidential: "Confidential",
} as const;
