import { useServerEvent } from "../../../../../app/connection";
import { inScope } from "../model";
import type { IssuesCache } from "./use-issues-cache";

export function useIssueEvents(projectId: string | null, cache: IssuesCache): void {
  useServerEvent("issue.updated", (event) => cache.upsert(event.issue));
  useServerEvent("issue.deleted", (event) => {
    if (inScope(event, projectId)) cache.remove(event.id);
  });
  useServerEvent("issue.commented", (event) => {
    if (inScope(event, projectId)) cache.addComment(event.comment);
  });
  useServerEvent("hello", () => cache.refresh());
}
