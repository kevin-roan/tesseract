import { sandboxKeys } from "@/features/sandbox/api/query-keys";

export const analyticsKeys = {
  usage: (sandboxId: string, days: number) => [...sandboxKeys.all(sandboxId), "usage", days] as const,
  limits: (sandboxId: string) => [...sandboxKeys.all(sandboxId), "claude-limits"] as const,
  sessions: (sandboxId: string, projectId: string | null) =>
    [...sandboxKeys.all(sandboxId), "sessions", projectId ? { projectId } : {}] as const,
};
