import type { AgentRun, ClaudeSession, InboxItem } from "@tesseract/protocol";
import type { ReactNode } from "react";
import type { NameLookup } from "../timeline/run-info";
import type { ManageAction, SyncReport } from "./model";

export interface ConversationSyncContext {
  projectId: string;
  compact: boolean;
  running: boolean;
  report(report: SyncReport | null): void;
}

/** The conversation sits in the preview window: a short header, and the window is told about unsent messages. */
export interface ConversationPreviewControls {
  onExpand(runId: string): void;
  onClose(): void;
  /** Whether the reply box holds text, files or brain contexts. */
  onUnsentChange(unsent: boolean): void;
}

export interface ConversationViewProps {
  runId: string;
  run?: AgentRun | null;
  runs?: readonly AgentRun[];
  names?: NameLookup;
  sessions?: readonly ClaudeSession[];
  inboxItems?: readonly InboxItem[];
  active?: boolean;
  compact?: boolean;
  /** Opens with the caret in the reply box. */
  autoFocus?: boolean;
  renderSync?: (context: ConversationSyncContext) => ReactNode;
  discard?: (() => void) | null;
  syncReport?: SyncReport | null;
  onSyncReport?(report: SyncReport | null): void;
  onSelectRun(runId: string): void;
  /** Leaves the conversation for the screen it was opened from. */
  onBack?(): void;
  onRunChanged?(run: AgentRun): void;
  onFollowUpStarted?(run: AgentRun): void;
  onManage?(action: ManageAction, run: AgentRun): void;
  onMarkRead?(item: InboxItem): void;
  onOpenItem?(item: InboxItem): void;
  onOpenTerminal?(terminalId: string): void;
  preview?: ConversationPreviewControls;
  className?: string;
}
