import type { AgentRun } from "@tesseract/protocol";
import { formatRelativeTime, joinMeta } from "../../features/agents/format";
import { chatTitle, projectName, type ProjectNames } from "../../features/agents/model";
import { PALETTE_LABELS } from "./labels";
import type { PaletteCommand } from "./types";

function activity(run: AgentRun): string {
  return run.endedAt ?? run.startedAt;
}

/** One entry per chat (its newest turn), newest first; matches the prompt and the project name. */
export function conversationCommands(
  runs: readonly AgentRun[],
  names: ProjectNames,
  now: number,
  open: (runId: string) => void,
  claudeTitles = false,
): PaletteCommand[] {
  const latest = new Map<string, AgentRun>();
  for (const run of runs) {
    if (run.archivedAt) continue;
    const key = run.sessionId ?? run.id;
    const current = latest.get(key);
    if (!current || activity(run) > activity(current)) latest.set(key, run);
  }
  return [...latest.values()]
    .sort((a, b) => (activity(a) < activity(b) ? 1 : activity(a) > activity(b) ? -1 : 0))
    .map((run) => {
      const project = run.projectId ? projectName(run.projectId, names) : null;
      return {
        id: `conversation:${run.id}`,
        title: chatTitle(run, claudeTitles),
        group: PALETTE_LABELS.groups.conversations,
        icon: run.state === "running" ? ("activity" as const) : ("agents" as const),
        subtitle: joinMeta(project, formatRelativeTime(activity(run), now)),
        redactSubtitle: project !== null,
        keywords: [run.prompt ?? "", run.title ?? "", project ?? ""],
        run: () => open(run.id),
      };
    });
}
