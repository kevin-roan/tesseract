import type { IconName } from "../../../theme/icons";
import type { ChatGrouping, ChatView } from "../../../features/overview/chats-types";

export const SEARCH_SHORTCUT = "/";
export const EDITABLE_SELECTOR = "input, textarea, select, [contenteditable='true'], [role='textbox']";
export const MODAL_SELECTOR = '[aria-modal="true"]';
export const ROW_SELECTOR = "[role='listitem'] > [tabindex='0']";
export const ROW_NAV_STEP: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };
export const STATE_SPINNER_SIZE = 14;
export const SKELETON_ROWS = 6;
export const ROW_ACTION_SIZE = 24;

export const VIEW_ICONS: Record<ChatView, IconName> = { chats: "chat", projects: "projects" };
export const GROUPING_ICONS: Record<ChatGrouping, IconName> = { date: "uptime", project: "project", status: "status-progress" };
