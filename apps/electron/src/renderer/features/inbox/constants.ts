import type { InboxKind } from "@tesseract/protocol";
import type { PageId } from "../../../shared/routes";
import type { Tone } from "../../theme/colors";
import type { IconName } from "../../theme/icons";
import { AGENTS_QUERY_KEYS } from "../agents/constants";
import { VERDICT_ICON } from "../verdicts/constants";
import type { InboxKindMeta, InboxSectionId } from "./types";

/** Under the unread-only key of the Agents page, so refreshing that one refreshes this list too. */
export const INBOX_QUERY_KEY = [...AGENTS_QUERY_KEYS.inbox, "all"] as const;

export const INBOX_PAGE: PageId = "inbox";
export const INBOX_ICON: IconName = "notifications";
export const INBOX_MAX_WIDTH = 860;
export const INBOX_SKELETON_ROWS = 5;
export const ALL_INBOX_PROJECTS = "__all__";
export const INBOX_SECTIONS: readonly InboxSectionId[] = ["attention", "unread", "earlier"];

export const INBOX_KIND_META: Record<InboxKind, InboxKindMeta> = {
  needs_input: { icon: "chat", tone: "warning", chat: true },
  permission: { icon: "warning", tone: "warning", chat: true },
  completed: { icon: null, tone: "success", chat: true },
  failed: { icon: "failed", tone: "danger", chat: true },
  status: { icon: "info", tone: "info", chat: false },
  file: { icon: "save", tone: "info", chat: false },
  verdict: { icon: VERDICT_ICON, tone: "info", chat: false },
};

export const INBOX_DOT_TONES: Record<"attention" | "unread", Tone> = { attention: "warning", unread: "info" };
