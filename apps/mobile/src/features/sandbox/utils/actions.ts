import type { InputMode } from "@tesseract/protocol";
import {
  AppWindowIcon,
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowLineDownIcon,
  ArrowLineUpIcon,
  ArrowsDownUpIcon,
  ChatCircleDotsIcon,
  ArrowUUpLeftIcon,
  CodeIcon,
  CornersInIcon,
  CornersOutIcon,
  CubeIcon,
  CursorClickIcon,
  DeviceRotateIcon,
  FilesIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  FolderSimpleIcon,
  GitBranchIcon,
  GlobeIcon,
  HandPointingIcon,
  HardDrivesIcon,
  PencilSimpleIcon,
  PencilSimpleLineIcon,
  StopIcon,
  TerminalIcon,
  TrashIcon,
  XCircleIcon,
} from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import type { PropertyItem } from "@/components/ui/property-list";

import type { SyncActionId } from "./sync";

type ActionTemplate = Omit<HeaderAction, "onPress"> & { tone?: "danger" };

export const PROJECTS_HEADER_ACTIONS = {
  add: { id: "new-project", icon: FolderPlusIcon, label: "New project" },
  files: { id: "files", icon: FilesIcon, label: "Shared files" },
} satisfies Record<string, ActionTemplate>;

export const TASKS_HEADER_ACTIONS = {
  askClaude: { id: "ask-claude", icon: ChatCircleDotsIcon, label: "Ask AI" },
  shell: { id: "shell", icon: TerminalIcon, label: "Open a shell" },
} satisfies Record<string, ActionTemplate>;

/** The project screen's header actions, left to right. */
export const PROJECT_ACTIONS = {
  askClaude: { id: "ask-claude", icon: ChatCircleDotsIcon, label: "Ask AI" },
  claudeSession: { id: "claude-session", icon: CodeIcon, label: "Agent session" },
  shell: { id: "shell", icon: TerminalIcon, label: "Shell" },
  rename: { id: "rename", icon: PencilSimpleLineIcon, label: "Rename" },
} satisfies Record<string, ActionTemplate>;

export const PROJECT_PROPERTIES = {
  stack: { id: "stack", icon: CubeIcon, label: "Stack" },
  branch: { id: "branch", icon: GitBranchIcon, label: "Branch" },
  storage: { id: "storage", icon: HardDrivesIcon, label: "Storage" },
  files: { id: "files", icon: FolderOpenIcon, label: "Files" },
  location: { id: "location", icon: FolderSimpleIcon, label: "Location" },
} satisfies Record<string, Omit<PropertyItem, "value">>;

export const PROJECT_MENU_ACTIONS = {
  rename: { id: "rename", icon: PencilSimpleIcon, label: "Rename" },
  remove: { id: "remove", icon: TrashIcon, label: "Remove", tone: "danger" },
} satisfies Record<string, ActionTemplate>;

export const PAGE_ACTIONS = {
  reconnect: { id: "reconnect", icon: ArrowClockwiseIcon, label: "Reconnect" },
  closeSession: { id: "close-session", icon: XCircleIcon, label: "Close session", tone: "danger" },
  cancel: { id: "cancel", icon: StopIcon, label: "Cancel", tone: "danger" },
  sync: { id: "sync", icon: ArrowsDownUpIcon, label: "Sync" },
} satisfies Record<string, ActionTemplate>;

export const SYNC_ACTIONS: Record<SyncActionId, ActionTemplate> = {
  pull: { id: "pull", icon: ArrowLineUpIcon, label: "Sync to host" },
  get: { id: "get", icon: ArrowLineDownIcon, label: "Sync from host" },
  revert: { id: "revert", icon: ArrowCounterClockwiseIcon, label: "Revert last sync", tone: "danger" },
  discard: { id: "discard", icon: ArrowUUpLeftIcon, label: "Discard changes", tone: "danger" },
};

export const INPUT_MODE_ACTIONS = {
  trackpad: { id: "input-mode", icon: CursorClickIcon, label: "Trackpad mode. Switch to touch mode" },
  touch: { id: "input-mode", icon: HandPointingIcon, label: "Touch mode. Switch to trackpad mode" },
} satisfies Record<InputMode, ActionTemplate>;

export const DISPLAY_ACTIONS = {
  browser: { id: "browser", icon: GlobeIcon, label: "Show the browser's page" },
  windows: { id: "windows", icon: AppWindowIcon, label: "Show open windows" },
  rotate: { id: "rotate", icon: DeviceRotateIcon, label: "Rotate screen" },
  fullscreen: { id: "fullscreen", icon: CornersOutIcon, label: "Full screen" },
  exitFullscreen: { id: "exit-fullscreen", icon: CornersInIcon, label: "Exit full screen" },
} satisfies Record<string, ActionTemplate>;
