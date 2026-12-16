import type { AgentRun, AgentRunBatchResult, DeleteSessions } from "@tesseract/protocol";
import { DeleteSessionsSchema } from "@tesseract/protocol";
import type { AgentRunService } from "./agent-runs";
import type { UsageService } from "./usage";

/** Deletes whole chats: the Claude transcripts and every agent run that belongs to them. */
export class SessionService {
  constructor(
    private readonly usage: UsageService,
    private readonly agentRuns: AgentRunService,
    private readonly runs: () => AgentRun[],
  ) {}

  async delete(input: DeleteSessions): Promise<AgentRunBatchResult> {
    const { sessionIds, runIds } = DeleteSessionsSchema.parse(input);
    const removed = new Set(await this.usage.deleteSessions(sessionIds));
    const ids = new Set(runIds);
    for (const run of this.runs()) {
      const sessions = [run.sessionId, run.resumedSessionId];
      if (sessions.some((id) => id && removed.has(id))) ids.add(run.id);
    }
    if (ids.size > 0) this.agentRuns.delete({ ids: [...ids] });
    return { count: Math.max(removed.size, ids.size) };
  }
}
