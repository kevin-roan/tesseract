import type { InboxItem, InboxKind } from "@tesseract/protocol";
import type { AppCommand, AppNotification } from "../../../shared/contracts/app";
import { DESKTOP_NOTIFICATION_LABELS } from "./labels";
import { attentionOpenTarget, type ProjectNames } from "./model";

const NOTIFY_KINDS: readonly InboxKind[] = ["needs_input", "permission", "completed", "failed", "file", "verdict"];
const OUTCOME_KINDS: readonly InboxKind[] = ["completed", "failed"];
const DEDUPE_MS = 15_000;
const RUN_DEDUPE_MS = 6 * 60 * 60_000;

function openCommand(item: InboxItem): AppCommand {
  if (item.kind === "verdict") return { type: "navigate", page: "verdicts", params: item.verdictId ? { verdictId: item.verdictId } : {} };
  const target = attentionOpenTarget(item);
  if (target?.kind === "file") return { type: "navigate", page: "files", params: { artifactId: target.artifactId, projectId: target.projectId } };
  if (target?.kind === "run") return { type: "navigate", page: "agents", params: { runId: target.runId } };
  if (target?.kind === "terminal") return { type: "navigate", page: "terminals", params: { terminalId: target.terminalId } };
  return { type: "navigate", page: "agents", params: { filter: "attention" } };
}

export function inboxNotification(item: InboxItem, names: ProjectNames): AppNotification {
  const project = item.projectId ? (names[item.projectId] ?? item.projectId) : null;
  return {
    id: `inbox:${item.id}`,
    title: project ? `${project} · ${item.title}` : `${DESKTOP_NOTIFICATION_LABELS.appName} · ${item.title}`,
    body: item.body,
    command: openCommand(item),
  };
}

/**
 * Decides which inbox updates become desktop notifications, mirroring the controller's push rules: unread items
 * that need the user or report an outcome, each once (a run's outcome once, though its Stop hook and its end both bump it).
 */
export class InboxNotifier {
  private readonly recent = new Map<string, number>();

  constructor(private readonly now: () => number = Date.now) {}

  shouldNotify(item: InboxItem): boolean {
    if (item.readAt !== null || !NOTIFY_KINDS.includes(item.kind)) return false;
    const now = this.now();
    for (const [key, until] of this.recent) if (now >= until) this.recent.delete(key);
    const runKey = item.agentRunId !== null && OUTCOME_KINDS.includes(item.kind) ? `${item.id}:${item.agentRunId}` : null;
    if (this.recent.has(item.id) || (runKey !== null && this.recent.has(runKey))) return false;
    this.recent.set(item.id, now + DEDUPE_MS);
    if (runKey !== null) this.recent.set(runKey, now + RUN_DEDUPE_MS);
    return true;
  }
}
