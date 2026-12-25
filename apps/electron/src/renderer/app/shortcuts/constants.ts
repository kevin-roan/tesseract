import { chatJumpTitle, SHORTCUT_TITLES as T } from "./labels";

export const SHORTCUT_GROUPS = ["navigation", "chat", "terminal", "voice", "window"] as const;
export type ShortcutGroup = (typeof SHORTCUT_GROUPS)[number];

export const CHAT_JUMPS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
type ChatJumpId = `chatJump${(typeof CHAT_JUMPS)[number]}`;

export type ShortcutId = keyof typeof T | ChatJumpId;

export interface DefaultBinding {
  keys: string;
  when?: string;
}

export interface ShortcutDefinition {
  title: string;
  group: ShortcutGroup;
  bindings: readonly DefaultBinding[];
  repeat?: boolean;
  /** Works while a dialog is open. */
  inDialog?: boolean;
}

const NOT_TERMINAL = "!terminalFocus";
const TERMINAL = "terminalFocus";
const VIM = "vimNormal";
const IDLE = "chatOpen && !terminalFocus && !textFocus";

const app = (...keys: string[]): DefaultBinding[] => keys.map((key) => ({ keys: key, when: NOT_TERMINAL }));
const prefix = (...keys: string[]): DefaultBinding[] => keys.map((key) => ({ keys: `Prefix ${key}` }));
const leader = (...keys: string[]): DefaultBinding[] => keys.map((key) => ({ keys: `Leader ${key}`, when: VIM }));

/** Prefix bindings follow the user's tmux keys, Leader bindings the Neovim ones. */
const NAMED: Record<keyof typeof T, ShortcutDefinition> = {
  palette: { title: T.palette, group: "navigation", bindings: [...app("CmdOrCtrl+K"), ...prefix(":", "Space"), ...leader("f f")] },
  conversationSearch: { title: T.conversationSearch, group: "navigation", bindings: [...app("CmdOrCtrl+P"), ...prefix("w"), ...leader("f b")] },
  back: { title: T.back, group: "navigation", bindings: app("CmdOrCtrl+[") },
  forward: { title: T.forward, group: "navigation", bindings: app("CmdOrCtrl+]") },
  toggleSidebar: { title: T.toggleSidebar, group: "navigation", bindings: [...app("CmdOrCtrl+B"), ...prefix("b"), ...leader("e")] },
  goOverview: { title: T.goOverview, group: "navigation", bindings: [] },
  goInbox: { title: T.goInbox, group: "navigation", bindings: prefix("Shift+I") },
  goChats: { title: T.goChats, group: "navigation", bindings: prefix("s") },
  goBrain: { title: T.goBrain, group: "navigation", bindings: prefix("Shift+B") },
  goProjects: { title: T.goProjects, group: "navigation", bindings: prefix("Shift+P") },
  goIssues: { title: T.goIssues, group: "navigation", bindings: [] },
  goShell: { title: T.goShell, group: "navigation", bindings: [] },
  goTerminals: { title: T.goTerminals, group: "navigation", bindings: [] },
  preferences: { title: T.preferences, group: "navigation", bindings: app("CmdOrCtrl+,", "CmdOrCtrl+D") },
  keybindings: { title: T.keybindings, group: "navigation", bindings: prefix("?") },
  themes: { title: T.themes, group: "navigation", bindings: prefix("Shift+T") },
  toggleVim: { title: T.toggleVim, group: "navigation", bindings: prefix("Shift+V") },
  refresh: { title: T.refresh, group: "navigation", bindings: [...app("CmdOrCtrl+R", "F5"), ...prefix("r")] },

  newConversation: { title: T.newConversation, group: "chat", bindings: [...prefix("c", "Shift+C"), ...app("CmdOrCtrl+Shift+N"), ...leader("t o")] },
  floatingChat: { title: T.floatingChat, group: "chat", bindings: prefix("a") },
  chatNext: { title: T.chatNext, group: "chat", bindings: [{ keys: "Prefix n", when: NOT_TERMINAL }, { keys: "Shift+L", when: VIM }, ...leader("t n"), { keys: "Ctrl+Shift+Right", when: IDLE }] },
  chatPrevious: { title: T.chatPrevious, group: "chat", bindings: [{ keys: "Prefix Shift+N", when: NOT_TERMINAL }, { keys: "Shift+H", when: VIM }, ...leader("t p"), { keys: "Ctrl+Shift+Left", when: IDLE }] },
  chatFocusComposer: { title: T.chatFocusComposer, group: "chat", bindings: prefix("i") },
  chatDiff: { title: T.chatDiff, group: "chat", bindings: [...prefix("g"), ...leader("g s")] },
  chatOpenWindow: { title: T.chatOpenWindow, group: "chat", bindings: prefix("!") },
  chatStop: { title: T.chatStop, group: "chat", bindings: prefix("Ctrl+C") },
  chatClear: { title: T.chatClear, group: "chat", bindings: app("Alt+C") },
  chatFork: { title: T.chatFork, group: "chat", bindings: prefix("f") },
  chatHandoff: { title: T.chatHandoff, group: "chat", bindings: prefix("Shift+F") },
  chatArchive: { title: T.chatArchive, group: "chat", bindings: prefix("&") },

  shellOpen: { title: T.shellOpen, group: "terminal", bindings: prefix("p") },
  shellNew: { title: T.shellNew, group: "terminal", bindings: prefix("t") },
  terminalToggle: { title: T.terminalToggle, group: "terminal", bindings: [{ keys: "CmdOrCtrl+`" }, ...prefix("d")] },
  splitRight: { title: T.splitRight, group: "terminal", bindings: [...prefix("-", "%"), ...leader("s v")] },
  splitDown: { title: T.splitDown, group: "terminal", bindings: [...prefix("v"), ...leader("s h")] },
  paneLeft: { title: T.paneLeft, group: "terminal", bindings: prefix("h", "Left") },
  paneDown: { title: T.paneDown, group: "terminal", bindings: prefix("j", "Down") },
  paneUp: { title: T.paneUp, group: "terminal", bindings: prefix("k", "Up") },
  paneRight: { title: T.paneRight, group: "terminal", bindings: prefix("l", "Right") },
  resizeLeft: { title: T.resizeLeft, group: "terminal", bindings: prefix("Ctrl+H") },
  resizeDown: { title: T.resizeDown, group: "terminal", bindings: prefix("Ctrl+J") },
  resizeUp: { title: T.resizeUp, group: "terminal", bindings: prefix("Ctrl+K") },
  resizeRight: { title: T.resizeRight, group: "terminal", bindings: prefix("Ctrl+L") },
  paneZoom: { title: T.paneZoom, group: "terminal", bindings: [...prefix("m", "z"), ...leader("s m")] },
  paneClose: { title: T.paneClose, group: "terminal", bindings: [...prefix("x"), ...leader("s x")] },
  paneCloseOthers: { title: T.paneCloseOthers, group: "terminal", bindings: prefix("e") },
  terminalNext: { title: T.terminalNext, group: "terminal", bindings: [{ keys: "Prefix n", when: TERMINAL }, { keys: "Ctrl+Shift+Right", when: TERMINAL }] },
  terminalPrevious: { title: T.terminalPrevious, group: "terminal", bindings: [{ keys: "Prefix Shift+N", when: TERMINAL }, { keys: "Ctrl+Shift+Left", when: TERMINAL }] },
  sendPrefix: { title: T.sendPrefix, group: "terminal", bindings: [{ keys: "Prefix Prefix", when: TERMINAL }] },

  voiceDictate: { title: T.voiceDictate, group: "voice", bindings: [{ keys: "Alt+Space" }] },

  zoomIn: { title: T.zoomIn, group: "window", bindings: app("CmdOrCtrl+Plus", "CmdOrCtrl+=", "CmdOrCtrl+NumpadAdd"), repeat: true, inDialog: true },
  zoomOut: { title: T.zoomOut, group: "window", bindings: app("CmdOrCtrl+-", "CmdOrCtrl+NumpadSubtract"), repeat: true, inDialog: true },
  zoomReset: { title: T.zoomReset, group: "window", bindings: app("CmdOrCtrl+0", "CmdOrCtrl+Numpad0"), inDialog: true },
  hide: { title: T.hide, group: "window", bindings: app("CmdOrCtrl+W"), inDialog: true },
  quit: { title: T.quit, group: "window", bindings: app("CmdOrCtrl+Q"), inDialog: true },
};

const JUMPS = Object.fromEntries(
  CHAT_JUMPS.map((position) => [`chatJump${position}`, { title: chatJumpTitle(position), group: "chat", bindings: prefix(String(position)) } satisfies ShortcutDefinition]),
) as unknown as Record<ChatJumpId, ShortcutDefinition>;

export const SHORTCUTS: Record<ShortcutId, ShortcutDefinition> = { ...NAMED, ...JUMPS };

export const SHORTCUT_ORDER = Object.keys(SHORTCUTS) as readonly ShortcutId[];

export const MAC_MENU_ACCELERATORS: readonly string[] = [
  "CmdOrCtrl+Q",
  "CmdOrCtrl+,",
  "CmdOrCtrl+R",
  "CmdOrCtrl+W",
  "CmdOrCtrl+N",
  "CmdOrCtrl+Plus",
  "CmdOrCtrl+=",
  "CmdOrCtrl+-",
  "CmdOrCtrl+0",
];

export const MODAL_SELECTOR = '[aria-modal="true"]';

export const KEY_TOKENS: Record<string, { key?: string; code?: string }> = {
  plus: { key: "+" },
  numpadadd: { code: "NumpadAdd" },
  numpadsubtract: { code: "NumpadSubtract" },
  numpad0: { code: "Numpad0" },
  esc: { key: "escape" },
  space: { key: " " },
  up: { key: "arrowup" },
  down: { key: "arrowdown" },
  left: { key: "arrowleft" },
  right: { key: "arrowright" },
};

export const MODIFIER_KEYS: readonly string[] = ["Control", "Shift", "Alt", "AltGraph", "Meta", "CapsLock", "Fn"];

export const KEY_HINTS_DELAY_MS = 500;
