import { useCallback, useState } from "react";
import type { Issue, IssuePriority, IssueStatus } from "@tesseract/protocol";

import { useRunChoice } from "@/features/chat/hooks/use-run-choice";
import { describeError } from "@/features/sandbox/utils/errors";

import { ISSUE_FORM_COPY } from "../utils/content";
import { claudeWillStart, defaultStatusFor, type IssueAssigneeChoice, assigneeFromChoice } from "../utils/issues";
import { useCreateIssue } from "./use-issue-mutations";

export type IssueProjectOption = { value: string; label: string };

type HumanAssignee = Exclude<IssueAssigneeChoice, "claude">;

type Draft = {
  title: string;
  description: string;
  status: IssueStatus | null;
  priority: IssuePriority;
  claude: boolean;
  human: HumanAssignee;
};

const EMPTY_DRAFT: Draft = { title: "", description: "", status: null, priority: "none", claude: false, human: "me" };

/** The create sheet. Until the user picks a status it follows the controller's default for the assignee. */
/** `projectId` null: the sheet asks for one of `projects` (the all-projects Issues screen). */
export function useIssueForm(projectId: string | null, onCreated?: (issue: Issue) => void, projects: readonly IssueProjectOption[] = []) {
  const create = useCreateIssue();
  const { mutate, reset } = create;
  const [visible, setVisible] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const known = projects.some(({ value }) => value === picked) ? picked : null;
  const target = projectId ?? known ?? (projects.length === 1 ? (projects[0]?.value ?? null) : null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [invalid, setInvalid] = useState<string | null>(null);

  const choice = useRunChoice(null);
  const runWith = draft.claude ? choice.chosen : null;

  const assignee = draft.claude ? "claude" : assigneeFromChoice(draft.human);
  const status = draft.status ?? defaultStatusFor(assignee);

  const patch = useCallback(
    (next: Partial<Draft>) => {
      setDraft((current) => ({ ...current, ...next }));
      setInvalid(null);
      reset();
    },
    [reset],
  );

  const open = useCallback(() => {
    reset();
    setInvalid(null);
    setDraft(EMPTY_DRAFT);
    setVisible(true);
  }, [reset]);

  const close = useCallback(() => setVisible(false), []);

  const submit = useCallback(() => {
    if (create.isPending) return;
    const title = draft.title.trim();
    if (!title) {
      setInvalid(ISSUE_FORM_COPY.titleRequired);
      return;
    }
    if (!target) {
      setInvalid(ISSUE_FORM_COPY.projectRequired);
      return;
    }
    const description = draft.description.trim();
    mutate(
      { projectId: target, title, status, priority: draft.priority, assignee, ...(description ? { description } : {}), ...(runWith ? { runWith } : {}) },
      {
        onSuccess: (issue) => {
          setVisible(false);
          onCreated?.(issue);
        },
      },
    );
  }, [create.isPending, draft, target, status, assignee, runWith, mutate, onCreated]);

  return {
    open,
    sheet: {
      visible,
      close,
      projects: projectId === null ? projects : [],
      project: target,
      setProject: (next: string) => {
        setPicked(next);
        setInvalid(null);
      },
      title: draft.title,
      setTitle: (title: string) => patch({ title }),
      description: draft.description,
      setDescription: (description: string) => patch({ description }),
      status,
      setStatus: (next: IssueStatus) => patch({ status: next }),
      priority: draft.priority,
      setPriority: (priority: IssuePriority) => patch({ priority }),
      claude: draft.claude,
      setClaude: (claude: boolean) => patch({ claude }),
      choice,
      human: draft.human,
      setHuman: (human: HumanAssignee) => patch({ human }),
      claudeHint: draft.claude
        ? claudeWillStart(assignee, status)
          ? ISSUE_FORM_COPY.claudeStarts
          : ISSUE_FORM_COPY.claudeWaits
        : ISSUE_FORM_COPY.claudeOff,
      error: invalid ?? (create.error ? describeError(create.error) : null),
      saving: create.isPending,
      submit,
    },
  };
}

export type IssueFormState = ReturnType<typeof useIssueForm>["sheet"];
