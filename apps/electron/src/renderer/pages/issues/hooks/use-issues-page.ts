import type { IssueStatus } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeError } from "../../../app/connection";
import { useNavigateTo, usePageParams } from "../../../app/navigation";
import { showToast } from "../../../components/Toast";
import { useCreateShortcut } from "../../projects/tabs/issues/hooks/use-create-shortcut";
import { useIssueActions } from "../../projects/tabs/issues/hooks/use-issue-actions";
import { useIssueEvents } from "../../projects/tabs/issues/hooks/use-issue-events";
import { useIssueList } from "../../projects/tabs/issues/hooks/use-issue-list";
import { useBoardDrag } from "../../projects/tabs/issues/hooks/use-board-drag";
import { useIssuesCache } from "../../projects/tabs/issues/hooks/use-issues-cache";
import { isClosed, issueColumns, issuesView, knownLabels } from "../../projects/tabs/issues/model";
import { useWorkspaceProjects } from "../../../features/projects/hooks/use-workspace";
import { ALL_PROJECTS_CHOICE } from "../../../features/issues/constants";
import { countOpen, filterIssues, filtersActive, knownPeople, projectFromChoice, projectRefs, retryableIssues } from "../../../features/issues/model";
import { ISSUES_PAGE_LABELS as L } from "../../../features/issues/labels";
import type { IssueLayout } from "../../projects/tabs/issues/types";
import type { AssigneeFilter } from "../../../features/issues/types";

export interface IssuesPageParams {
  issueId?: string;
  projectId?: string;
  create?: boolean;
}

const report = (error: unknown) => void showToast(describeError(error));

export function useIssuesPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigateTo();
  const { params, at } = usePageParams<IssuesPageParams>();
  const cache = useIssuesCache(null);
  const list = useIssueList(null, true);
  useIssueEvents(null, cache);
  const actions = useIssueActions(cache, report);
  const { projects: workspaceProjects } = useWorkspaceProjects();
  const projects = useMemo(() => projectRefs(workspaceProjects ?? []), [workspaceProjects]);

  const [project, setProject] = useState<string>(ALL_PROJECTS_CHOICE);
  const [assignee, setAssignee] = useState<AssigneeFilter>("all");
  const [layout, setLayout] = useState<IssueLayout>("board");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createStatus, setCreateStatus] = useState<IssueStatus | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (!params) return;
    if (params.projectId) setProject(params.projectId);
    if (params.issueId) setSelectedId(params.issueId);
    if (params.create) setCreateOpen(true);
  }, [params, at]);

  const openCreate = useCallback((status: IssueStatus | null = null) => {
    setCreateStatus(status);
    setCreateOpen(true);
  }, []);
  const closeCreate = useCallback(() => setCreateOpen(false), []);
  const closeSheet = useCallback(() => setSelectedId(null), []);
  const clearFilters = useCallback(() => {
    setProject(ALL_PROJECTS_CHOICE);
    setAssignee("all");
  }, []);
  useCreateShortcut(rootRef, !createOpen, openCreate);

  const issues = list.issues;
  const visible = useMemo(() => (issues ? filterIssues(issues, project, assignee) : []), [issues, project, assignee]);
  const columns = useMemo(() => issueColumns(visible), [visible]);
  const labels = useMemo(() => knownLabels(issues ?? []), [issues]);
  const people = useMemo(() => knownPeople(issues ?? []), [issues]);
  const selected = useMemo(() => issues?.find((issue) => issue.id === selectedId) ?? null, [issues, selectedId]);

  const drag = useBoardDrag(actions.move);

  const create = useCallback(
    async (...args: Parameters<typeof actions.create>) => {
      const issue = await actions.create(...args);
      if (issue) setCreateOpen(false);
      return issue;
    },
    [actions],
  );

  const retryable = useMemo(() => retryableIssues(visible), [visible]);
  const retryFailed = useCallback(async () => {
    if (retryable.length === 0) {
      void showToast(L.nothingToRetry);
      return;
    }
    void showToast(L.retrying(retryable.length));
    await Promise.all(retryable.map((issue) => actions.dispatch(issue.id)));
  }, [retryable, actions]);

  const closed = useMemo(() => visible.filter((issue) => isClosed(issue.status)), [visible]);
  const archiveClosed = useCallback(async () => {
    if (closed.length === 0) {
      void showToast(L.nothingToArchive);
      return;
    }
    await actions.archive(closed.map((issue) => issue.id));
    void showToast(L.archivedClosed(closed.length));
  }, [closed, actions]);

  const viewRun = useCallback((runId: string) => navigate("agents", { runId }), [navigate]);

  return {
    rootRef,
    view: issuesView(issues, list.error),
    error: list.error,
    refresh: list.refresh,
    visible,
    columns,
    layout,
    setLayout,
    drag,
    openCount: countOpen(visible),
    labels,
    people,
    projects,
    project,
    setProject,
    assignee,
    setAssignee,
    filtered: filtersActive(project, assignee),
    clearFilters,
    createProjectId: projectFromChoice(project),
    selected,
    select: setSelectedId,
    closeSheet,
    createOpen,
    createStatus,
    openCreate,
    closeCreate,
    create,
    actions,
    viewRun,
    retryCount: retryable.length,
    retryFailed,
    closedCount: closed.length,
    archiveClosed,
  };
}

export type IssuesPageModel = ReturnType<typeof useIssuesPage>;
