import type { AgentRun, ClaudeSession, InboxItem } from "@tesseract/protocol";
import type { MenuSections } from "../../../components/ActionMenu";
import { AGENT_MODEL_PICKER_LABELS, CLEAR_LABELS, CONVERSATION_LABELS, FORK_LABELS, HANDOFF_LABELS, MANAGE_LABELS } from "../../../features/agents/labels";
import type { Tone } from "../../../theme/colors";
import {
  canManage,
  followUpState,
  isArchived,
  isAttentionItem,
  isFileItem,
  terminalForRun,
  type FollowUpState,
} from "../../../features/agents/model";
import { SYNC_MENU_LABELS } from "./labels";
import type { LinkState } from "./feed";

export { canManage, followUpState, isArchived, isFileItem, terminalForRun, type FollowUpState };

export type ManageAction = "archive" | "unarchive" | "delete";

export interface SyncReport {
  message: string;
  tone: Tone;
}

export interface ConversationNotice {
  key: string;
  message: string;
  tone: Tone;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}

export interface HeaderActions {
  stop: boolean;
  retry: boolean;
  terminalId: string | null;
  sync: boolean;
  archive: boolean;
  unarchive: boolean;
}

export function lockedReason(state: FollowUpState, name: string): string | null {
  if (state === "running") return CONVERSATION_LABELS.followUpRunning(name);
  if (state === "no_session") return CONVERSATION_LABELS.followUpNoSession;
  return null;
}

export function isNoticeItem(item: InboxItem): boolean {
  return !item.readAt && (isAttentionItem(item) || isFileItem(item));
}

export function noticeItemsForRun(run: AgentRun | null, items: readonly InboxItem[]): InboxItem[] {
  if (!run) return [];
  const session = run.sessionId;
  return items.filter(
    (item) => isNoticeItem(item) && (item.agentRunId === run.id || (Boolean(session) && item.sessionId === session && !item.agentRunId)),
  );
}

export function headerActions(run: AgentRun | null, sessions: readonly ClaudeSession[]): HeaderActions {
  const manageable = canManage(run);
  const archived = isArchived(run);
  return {
    stop: run?.state === "running",
    retry: run?.state === "failed" && !archived,
    terminalId: terminalForRun(run, sessions),
    sync: Boolean(run?.projectId),
    archive: manageable && !archived,
    unarchive: manageable && archived,
  };
}

export interface NoticeInput {
  link: LinkState;
  error: string | null;
  syncReport: SyncReport | null;
  cleared?: boolean;
  /** The next message starts a fork of the chat. */
  forking?: boolean;
  /** Why the chat's provider can't go on. */
  blocked?: string | null;
}

export interface NoticeHandlers {
  dismissError(): void;
  dismissSync(): void;
  restoreChat?(): void;
  cancelFork?(): void;
  manageProviders?: () => void;
}

export function buildNotices({ link, error, syncReport, cleared = false, forking = false, blocked = null }: NoticeInput, handlers: NoticeHandlers): ConversationNotice[] {
  const notices: ConversationNotice[] = [];
  if (link === "reconnecting") notices.push({ key: "link", message: CONVERSATION_LABELS.reconnecting, tone: "warning" });
  else if (link === "polling") notices.push({ key: "link", message: CONVERSATION_LABELS.polling, tone: "info" });
  if (blocked) {
    notices.push({ key: "provider", message: blocked, tone: "warning", ...(handlers.manageProviders ? { actionLabel: AGENT_MODEL_PICKER_LABELS.manage, onAction: handlers.manageProviders } : {}) });
  }
  if (cleared) {
    notices.push({ key: "cleared", message: CLEAR_LABELS.notice, tone: "info", actionLabel: CLEAR_LABELS.restore, onAction: handlers.restoreChat });
  }
  if (forking) {
    notices.push({ key: "fork", message: FORK_LABELS.notice, tone: "info", actionLabel: FORK_LABELS.cancel, onAction: handlers.cancelFork });
  }
  if (error) {
    notices.push({ key: "error", message: error, tone: "danger", onDismiss: handlers.dismissError });
  }
  if (syncReport) {
    notices.push({
      key: "sync",
      message: syncReport.message,
      tone: syncReport.tone,
      onDismiss: handlers.dismissSync,
    });
  }
  return notices;
}

export interface MenuHandlers {
  copySession(): void;
  fork?: (() => void) | null;
  handoff?: (() => void) | null;
  reload(): void;
  discard: (() => void) | null;
  remove(): void;
}

export function menuSections(run: AgentRun | null, handlers: MenuHandlers): MenuSections {
  if (!run) return [];
  const general = [];
  if (run.sessionId) general.push({ id: "copy-session", label: CONVERSATION_LABELS.copySession, onSelect: handlers.copySession });
  if (handlers.fork) general.push({ id: "fork", label: FORK_LABELS.menu, onSelect: handlers.fork });
  if (handlers.handoff) general.push({ id: "handoff", label: HANDOFF_LABELS.menu, onSelect: handlers.handoff });
  if (run.state !== "running") general.push({ id: "reload", label: CONVERSATION_LABELS.reload, onSelect: handlers.reload });
  const destructive = [];
  if (run.projectId && handlers.discard) destructive.push({ id: "discard", label: SYNC_MENU_LABELS.discard, onSelect: handlers.discard, danger: true });
  if (canManage(run)) destructive.push({ id: "delete", label: MANAGE_LABELS.delete, onSelect: handlers.remove, danger: true });
  return [general, destructive];
}
