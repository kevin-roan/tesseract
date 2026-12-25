import type {
  AgentKind,
  AgentQuestion,
  AgentRun,
  AgentRunEvent,
  AgentRunMode,
  BrainContext,
  ClaudeAccountList,
  ClaudeAuthStatus,
  ClaudeCommand,
  ClaudeLimits,
  ClaudeSession,
  GitDetails,
  HostFolders,
  Project,
  ProviderSettings,
  SttStatus,
  TtsStatus,
} from "@tesseract/protocol";
import type { ThemeId } from "@tesseract/protocol/themes";
import type { QuestionDraft } from "@tesseract/protocol";
import type { AppSettings } from "../../src/shared/contracts/app";
import type { AttachmentFileData } from "../../src/shared/contracts/attachments";

export type TuiThemeId = ThemeId | "nvim" | "terminal";

export interface TerminalColors {
  fg: string | null;
  bg: string | null;
  palette: Partial<Record<number, string>>;
}

export type ColorDepth = "truecolor" | "256" | "none";

export interface TuiTheme {
  id: string;
  name: string;
  mode: "dark" | "light";
  depth: ColorDepth;
  /** Solid background that other colors are mixed with. */
  bg: string;
  /** What the background is painted with; empty leaves the terminal's own. */
  canvas: string;
  bgDim: string;
  surface: string;
  elevated: string;
  border: string;
  gutter: string;
  fg: string;
  fgMuted: string;
  fgDim: string;
  accent: string;
  red: string;
  orange: string;
  yellow: string;
  green: string;
  cyan: string;
  blue: string;
  purple: string;
  diffAddBg: string;
  diffDelBg: string;
  diffAddWordBg: string;
  diffDelWordBg: string;
  diffHunkBg: string;
}

export interface KeyEvent {
  raw: string;
  name: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  paste?: string;
  mouse?: MouseEvent;
}

export interface MouseEvent {
  kind: "wheel_up" | "wheel_down" | "press" | "release";
  button: number;
  x: number;
  y: number;
}

export type DiffLayout = "split" | "unified";
export type DiffSource = "working" | "run";

export type DiffLineKind = "context" | "add" | "del" | "meta";

export interface DiffSpan {
  text: string;
  changed: boolean;
}

export interface DiffLine {
  kind: DiffLineKind;
  oldLine: number | null;
  newLine: number | null;
  text: string;
  spans?: DiffSpan[];
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: DiffLine[];
}

export type DiffFileStatus = "modified" | "added" | "deleted" | "renamed" | "binary" | "untracked";

export interface DiffFile {
  path: string;
  oldPath?: string;
  status: DiffFileStatus;
  binary: boolean;
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
}

export interface DiffSplitRow {
  left: DiffLine | null;
  right: DiffLine | null;
  hunkHeader?: string;
}

export interface DiffStats {
  files: number;
  additions: number;
  deletions: number;
}

export interface DiffState {
  layout: DiffLayout;
  source: DiffSource;
  showFiles: boolean;
  focus: "files" | "patch";
  files: DiffFile[];
  stats: DiffStats;
  truncated: boolean;
  selectedIndex: number;
  fileScroll: number;
  patchScroll: number;
  reviewed: Set<string>;
  loading: boolean;
  error: string | null;
  branch: string | null;
  ahead: number;
  behind: number;
  runId: string | null;
  lastLoadedAt: number | null;
}

export type ComposerMode = "insert" | "normal";

export interface ComposerAttachment {
  token: string;
  file: AttachmentFileData;
}

export interface ComposerState {
  text: string;
  cursor: number;
  vimMode: boolean;
  mode: ComposerMode;
  history: string[];
  historyIndex: number;
  draftBeforeHistory: string;
  undoStack: Array<{ text: string; cursor: number }>;
  pendingKey: string;
  pendingEscape: string;
  pendingEscapeAt: number;
  attachments: ComposerAttachment[];
  nextAttachmentId: number;
}

export type AutocompleteKind = "slash" | "file";

export interface AutocompleteItem {
  id: string;
  label: string;
  detail: string;
  insert: string;
  kind: AutocompleteKind;
}

export interface ChatTurn {
  id: string;
  role: "user" | "assistant" | "system";
  runId?: string;
  ts: string;
  text: string;
  attachments?: string[];
  agent?: AgentKind;
  model?: string | null;
  providerId?: string | null;
  events: AgentRunEvent[];
  state?: AgentRun["state"];
  error?: string | null;
  durationMs?: number | null;
  tokens?: number | null;
  forkTurnId?: string | null;
}

export interface QuestionState {
  runId: string;
  question: AgentQuestion;
  drafts: QuestionDraft[];
  tabIndex: number;
  optionIndex: number;
  typingOther: boolean;
}

export interface Toast {
  id: number;
  kind: "info" | "success" | "warn" | "error";
  text: string;
  expiresAt: number;
}

export type ConnectionSource = "device" | "config" | "env" | "direct";

export interface MachineEntry {
  url: string;
  name: string | null;
  token: string;
  direct?: boolean;
  local?: boolean;
  active?: boolean;
}

export interface TuiConnection {
  baseUrl: string;
  token: string;
  name: string;
  runtime: "host" | "sandbox";
  source: ConnectionSource;
  localUrl?: string;
  started?: boolean;
  version?: string;
}

export interface CliPrefs {
  diffLayout: DiffLayout;
  sidebarOpen: boolean;
  showThinking: boolean;
  showTools: boolean;
  followNvimPalette: boolean;
  defaultMode: AgentRunMode;
  nvimTheme: boolean;
  terminalTheme: boolean;
}

export type SettingSection = "appearance" | "chat" | "keybindings" | "providers" | "accounts" | "voice" | "system" | "machines";

export interface SettingOption {
  value: string;
  label: string;
}

export interface SettingItem {
  key: string;
  section: SettingSection;
  label: string;
  description: string;
  kind: "boolean" | "enum" | "text" | "secret" | "number" | "action";
  value: string;
  options?: SettingOption[];
  readOnly?: boolean;
  remote?: boolean;
}

export type OverlayState =
  | { kind: "none" }
  | { kind: "palette"; query: string; index: number }
  | { kind: "projects"; tab: "projects" | "folders"; query: string; index: number; folders: HostFolders | null; loadingFolders: boolean; folderError: string | null; cloneInput?: string }
  | { kind: "sessions"; query: string; index: number; scope: "project" | "all"; searchResults: Array<{ id: string; title: string; subtitle: string; sessionId: string | null; runId: string | null; projectId: string | null }> | null; searching: boolean }
  | { kind: "model"; query: string; index: number }
  | { kind: "provider"; index: number }
  | { kind: "mode"; index: number }
  | { kind: "effort"; index: number }
  | { kind: "account"; index: number }
  | { kind: "theme"; index: number; previousTheme: TuiThemeId }
  | { kind: "settings"; section: SettingSection; index: number; editingKey: string | null; editValue: string; editCursor: number; items: SettingItem[] }
  | { kind: "brain"; index: number; creating: boolean; title: string; projectOnly: boolean }
  | { kind: "commit"; message: string; cursor: number }
  | { kind: "fork"; index: number }
  | { kind: "pair"; link: string | null; error: string | null }
  | { kind: "help" }
  | { kind: "confirm"; title: string; detail: string; action: "delete-session" | "quit" | "clear-chat" | "clear-claude-token" | "clear-gemini-key" | "logout-machine"; payload?: string };

export interface ChatState {
  connection: TuiConnection | null;
  projects: Project[];
  project: Project | null;
  git: GitDetails | null;
  sessions: ClaudeSession[];
  runs: AgentRun[];
  activeRun: AgentRun | null;
  sessionId: string | null;
  sessionTitle: string | null;
  turns: ChatTurn[];
  scrollOffset: number;
  autoScroll: boolean;
  showThinking: boolean;
  showTools: boolean;
  sidebarOpen: boolean;
  providerSettings: ProviderSettings | null;
  claudeAccounts: ClaudeAccountList | null;
  claudeAuth: ClaudeAuthStatus | null;
  claudeLimits: ClaudeLimits | null;
  claudeCommands: ClaudeCommand[];
  sttStatus: SttStatus | null;
  ttsStatus: TtsStatus | null;
  brainContexts: BrainContext[];
  selectedBrainIds: string[];
  agent: AgentKind;
  providerId: string | null;
  model: string | null;
  effort: string | null;
  mode: AgentRunMode;
  accountId: string | null;
  question: QuestionState | null;
  fileSuggestions: AutocompleteItem[];
  loading: boolean;
  statusMessage: string | null;
  error: string | null;
  totalTokens: number;
  incognito: boolean;
  wsConnected: boolean;
  startedAt: number | null;
}

export interface PaletteCommand {
  id: string;
  label: string;
  section: string;
  shortcut?: string;
  slash?: string;
  detail?: string;
}

export interface CliLaunchOptions {
  path?: string;
  project?: string;
  session?: string;
  device?: string;
  provider?: string;
  model?: string;
  effort?: string;
  mode?: AgentRunMode;
  theme?: string;
  pick: boolean;
  openDiff: boolean;
  altScreen: boolean;
}

export interface RenderContext {
  width: number;
  height: number;
  theme: TuiTheme;
  tick: number;
  incognito: boolean;
}

export interface TuiConfigSnapshot {
  settings: AppSettings;
  prefs: CliPrefs;
  raw: Record<string, unknown>;
  machines: MachineEntry[];
}
