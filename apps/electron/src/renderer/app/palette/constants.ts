import type { IconName } from "../../theme/icons";
import type { ShortcutId } from "../shortcuts/constants";

export const PALETTE_WIDTH_PX = 640;
export const PALETTE_RECENT_LIMIT = 5;
export const PALETTE_RESULT_LIMIT = 50;
export const MESSAGE_SEARCH = { debounceMs: 200, staleMs: 10_000, limit: 30 } as const;
export const MESSAGE_SEARCH_KEY = (query: string) => ["agents", "message-search", query] as const;
export const PALETTE_SOURCE_BUILTIN = "builtin";
export const PALETTE_SOURCE_PROJECTS = "projects";
export const PALETTE_HIGHLIGHT_LAYOUT_ID = "command-palette-highlight";
export const PALETTE_PROJECTS_KEY = ["projects"] as const;
export const PALETTE_SNAPSHOT_PARAM = "palette";

export const FUZZY_SPREAD_FACTOR = 4;
export const FUZZY_MIN_SPREAD = 10;

export const MATCH_SCORE = {
  exact: 1000,
  prefix: 800,
  wordPrefix: 600,
  substring: 400,
  keyword: 300,
  subtitle: 200,
  fuzzy: 100,
} as const;

export interface PaletteKeyCommand {
  id: ShortcutId;
  icon: IconName;
  /** Listed only while this is on screen. */
  needs?: "chat" | "terminal";
}

export const SHELL_COMMANDS: readonly PaletteKeyCommand[] = [
  { id: "shellOpen", icon: "terminal" },
  { id: "shellNew", icon: "terminal" },
  { id: "terminalToggle", icon: "panelBottom" },
  { id: "splitRight", icon: "splitRight" },
  { id: "splitDown", icon: "splitDown" },
  { id: "paneZoom", icon: "fit", needs: "terminal" },
  { id: "paneClose", icon: "close", needs: "terminal" },
  { id: "paneCloseOthers", icon: "close", needs: "terminal" },
  { id: "terminalNext", icon: "forward", needs: "terminal" },
  { id: "terminalPrevious", icon: "back", needs: "terminal" },
];

export const CHAT_COMMANDS: readonly PaletteKeyCommand[] = [
  { id: "chatNext", icon: "forward" },
  { id: "chatPrevious", icon: "back" },
  { id: "chatFocusComposer", icon: "compose", needs: "chat" },
  { id: "chatDiff", icon: "diff", needs: "chat" },
  { id: "chatStop", icon: "stop", needs: "chat" },
  { id: "chatClear", icon: "clear", needs: "chat" },
  { id: "chatFork", icon: "fork", needs: "chat" },
  { id: "chatHandoff", icon: "forward", needs: "chat" },
  { id: "chatArchive", icon: "archive", needs: "chat" },
  { id: "chatOpenWindow", icon: "external", needs: "chat" },
];
