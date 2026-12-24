import type { IssuePriority, IssueStatus } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useState } from "react";
import { UNASSIGNED } from "../../../../../features/issues/constants";
import type { AgentChoice } from "../../../../../features/agents/providers";
import type { AssigneeValue } from "../../../../../features/issues/types";
import { EMPTY_DRAFT } from "../constants";
import { canCreate, claudeHint, draftStatus } from "../model";
import type { IssueDraft } from "../types";

export function useIssueDraft(open: boolean, initialStatus: IssueStatus | null, initialProjectId: string | null = null) {
  const [draft, setDraft] = useState<IssueDraft>(EMPTY_DRAFT);

  useEffect(() => {
    if (open) setDraft({ ...EMPTY_DRAFT, status: initialStatus, projectId: initialProjectId });
  }, [open, initialStatus, initialProjectId]);

  const set = useCallback(<K extends keyof IssueDraft>(key: K, value: IssueDraft[K]) => setDraft((current) => ({ ...current, [key]: value })), []);

  const setters = useMemo(
    () => ({
      title: (value: string) => set("title", value),
      description: (value: string) => set("description", value),
      status: (value: IssueStatus) => set("status", value),
      priority: (value: IssuePriority) => set("priority", value),
      assignee: (value: AssigneeValue) => set("assignee", value),
      labels: (value: string[]) => set("labels", value),
      project: (value: string | null) => set("projectId", value),
      choice: (value: AgentChoice) => set("choice", value),
      claude: (on: boolean) => set("assignee", on ? { assignee: "claude", name: null } : UNASSIGNED),
    }),
    [set],
  );

  const status = draftStatus(draft);
  return { draft, status, hint: claudeHint(status, draft.assignee.assignee), valid: canCreate(draft), set: setters };
}
