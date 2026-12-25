import type { DesktopPolicy } from "@tesseract/protocol";
import type { DefineContract } from "../ipc-types";
import type { HostTailnetMode } from "./tailnet";
import type { KeybindingOverrides } from "../keybindings";
import type { PageId, PreferencesSectionId } from "../routes";
import type { Appearance, RuntimeInfo, WindowZoom } from "../runtime";
import type { CodeFontId, InterfaceFontId } from "../fonts";
import type { ThemeId } from "../themes";

export interface AppSettings {
  appearance: Appearance;
  darkTheme: ThemeId;
  lightTheme: ThemeId;
  interfaceFont: InterfaceFontId;
  codeFont: CodeFontId;
  /** The main window's zoom. */
  zoom: number;
  /** The zoom of the other windows, by kind. */
  windowZoom: WindowZoom;
  sidebarWidth: number;
  sidebarHidden: boolean;
  hostShellAutostart: boolean;
  hostShellIos: boolean;
  /** Host shell and host workspace on the Tesseract Network (docs/adr/0014-embedded-tailnet-and-tesseract-accounts.md). */
  hostTailnet: HostTailnetMode;
  sandboxAutostart: boolean;
  /** Optional feature sets turned on in Preferences, comma separated (src/shared/features.ts). */
  features: string;
  /** Hides project names, paths and account emails on screen (not real privacy: data and requests are unchanged). */
  incognito: boolean;
  /** Chats are named by a short title Claude writes (one small Haiku call per new chat) instead of the first line of the prompt. */
  claudeChatTitles: boolean;
  /** What a paired phone may do with this computer's screens without asking each time (docs/architecture/remote-desktop.md). */
  remoteDesktopPolicy: DesktopPolicy;
  /**
   * Path of the APNs key (`AuthKey_<Key ID>.p8`) that updates the iPhone's Dynamic Island; empty turns the pushes off.
   * Only for the app's publisher, so it has no settings UI: `tesseract config set apnsKeyFile`.
   */
  apnsKeyFile: string;
  apnsTeamId: string;
  /** Vim keys in every text field. */
  vimMode: boolean;
  /** Typed quickly in insert mode, returns to normal mode; empty turns it off. */
  vimEscape: string;
  /** The tmux-style prefix, written `Prefix` in bindings; empty turns prefix bindings off. */
  keyPrefix: string;
  /** Written `Leader` in bindings. */
  keyLeader: string;
  keybindings: KeybindingOverrides;
  /** Speed of read aloud; 1 is normal. */
  readAloudRate: number;
  /** Empty for the system's default voice. */
  readAloudVoice: string;
}

export interface AppPaths {
  configFile: string;
  userData: string;
  logs: string;
  stateDir: string;
  cacheDir: string;
}

export type AppCommand =
  | { type: "navigate"; page: PageId; params?: Record<string, unknown> }
  | { type: "preferences"; section?: PreferencesSectionId }
  | { type: "new-conversation" }
  | { type: "pair" }
  | { type: "pair-host" }
  | { type: "refresh" }
  | { type: "rediscover" }
  | { type: "about" }
  | { type: "deep-link"; url: string };

export interface AppNotification {
  id?: string;
  title: string;
  body?: string;
  command?: AppCommand;
}

export type CliInstallState = "installed" | "missing" | "conflict" | "unsupported";

export interface CliInstallStatus {
  state: CliInstallState;
  binaryPath: string | null;
  linkPath: string | null;
  message: string | null;
}

export type AppContract = DefineContract<{
  methods: {
    runtime(): RuntimeInfo;
    paths(): AppPaths;
    settings(): AppSettings;
    updateSettings(patch: Partial<AppSettings>): AppSettings;
    openExternal(url: string): void;
    showItemInFolder(path: string): void;
    notify(notification: AppNotification): void;
    cliStatus(): CliInstallStatus;
    installCli(): CliInstallStatus;
    rendererIdle(): void;
    quit(): void;
    relaunch(): void;
  };
  events: {
    command: AppCommand;
    settings: AppSettings;
  };
}>;
