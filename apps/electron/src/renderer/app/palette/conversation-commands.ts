import type { AgentRun } from "@tesseract/protocol";
import { formatRelativeTime, joinMeta } from "../../features/agents/format";
import { chatTitle, forkLookup, projectName, type ForkLookup, type ProjectNames } from "../../features/agents/model";
import { PALETTE_LABELS } from "./labels";
import type { PaletteCommand } from "./types";

function activity(run: AgentRun): string {
  return run.endedAt ?? run.startedAt;
}

export function conversationCommand(
  run: AgentRun,
  names: ProjectNames,
  now: number,
  open: (runId: string) => void,
  claudeTitles: boolean,
  forkOf: ForkLookup,
): PaletteCommand {
  const project = run.projectId ? projectName(run.projectId, names) : null;
  return {
    id: `conversation:${run.id}`,
    title: chatTitle(run, claudeTitles),
    group: PALETTE_LABELS.groups.conversations,
    icon: run.state === "running" ? "activity" : "agents",
    subtitle: joinMeta(project, formatRelativeTime(activity(run), now)),
    fork: forkOf(run),
    redactSubtitle: project !== null,
    keywords: [run.prompt ?? "", run.title ?? "", project ?? ""],
    run: () => open(run.id),
  };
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
  const forkOf = forkLookup(runs, claudeTitles);
  return [...latest.values()]
    .sort((a, b) => (activity(a) < activity(b) ? 1 : activity(a) > activity(b) ? -1 : 0))
    .map((run) => conversationCommand(run, names, now, open, claudeTitles, forkOf));
}
