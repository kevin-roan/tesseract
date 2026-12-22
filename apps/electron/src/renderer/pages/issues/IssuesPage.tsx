import { useMemo } from "react";
import { describeError } from "../../app/connection";
import { ActionButton } from "../../components/ActionButton";
import { EmptyState } from "../../components/EmptyState";
import { PageBody } from "../../components/PageBody";
import { CrossfadeStack } from "../../components/Section";
import { Spinner } from "../../components/Spinner";
import { Text } from "../../components/Text";
import { ISSUES_PAGE_ICON } from "../../features/issues/constants";
import { ISSUES_PAGE_LABELS as L } from "../../features/issues/labels";
import { usePageHeader } from "../../shell/header-store";
import { HeaderActions } from "../projects/HeaderActions";
import { CreateIssueDialog } from "../projects/tabs/issues/CreateIssueDialog";
import { IssueBoard } from "../projects/tabs/issues/IssueBoard";
import { IssueList } from "../projects/tabs/issues/IssueList";
import { IssueSheet } from "../projects/tabs/issues/IssueSheet";
import { ISSUES_LABELS } from "../projects/tabs/issues/labels";
import { useIssuesPage, type IssuesPageModel } from "./hooks/use-issues-page";
import { IssuesFilters } from "./IssuesFilters";
import styles from "./IssuesPage.module.css";

function IssuesContent({ page }: { page: IssuesPageModel }) {
  if (page.view === "loading") {
    return (
      <div className={styles.placeholder}>
        <Spinner size={24} label={ISSUES_LABELS.loading} />
      </div>
    );
  }
  if (page.view === "error") {
    return <EmptyState icon="warning" title={ISSUES_LABELS.loadFailed} message={describeError(page.error)} actionLabel={ISSUES_LABELS.tryAgain} onAction={page.refresh} />;
  }
  if (page.view === "empty") {
    return <EmptyState icon={ISSUES_PAGE_ICON} title={L.emptyTitle} message={L.emptyMessage} actionLabel={L.newIssue} onAction={() => page.openCreate()} />;
  }
  if (page.visible.length === 0) {
    return (
      <div className={styles.noMatches}>
        <Text variant="body" color="text-tertiary">
          {L.noMatches}
        </Text>
        {page.filtered ? <ActionButton size="sm" variant="flat" label={L.clearFilters} onClick={page.clearFilters} /> : null}
      </div>
    );
  }
  if (page.layout === "board") return <IssueBoard columns={page.columns} drag={page.drag} onOpen={page.select} onCreate={page.openCreate} />;
  return <IssueList columns={page.columns} onOpen={page.select} onCreate={page.openCreate} />;
}

export default function IssuesPage() {
  const page = useIssuesPage();
  const { refresh, openCreate, retryFailed, retryCount, archiveClosed, closedCount } = page;
  const actions = useMemo(
    () => (
      <HeaderActions
        items={[
          ...(retryCount > 0 ? [{ id: "retry", icon: "play" as const, label: L.retryFailed, onClick: () => void retryFailed() }] : []),
          ...(closedCount > 0 ? [{ id: "archive", icon: "archive" as const, label: L.archiveClosed, onClick: () => void archiveClosed() }] : []),
          { id: "refresh", icon: "refresh", label: L.refresh, onClick: refresh },
          { id: "create", icon: "add", label: L.newIssue, onClick: () => openCreate() },
        ]}
      />
    ),
    [refresh, openCreate, retryFailed, retryCount, archiveClosed, closedCount],
  );
  usePageHeader({ title: L.title, actions });
  return (
    <div ref={page.rootRef} className={styles.root}>
      <PageBody label={L.title} gap={12}>
        <IssuesFilters
          projects={page.projects}
          project={page.project}
          assignee={page.assignee}
          shown={page.visible.length}
          open={page.openCount}
          layout={page.layout}
          onProject={page.setProject}
          onAssignee={page.setAssignee}
          onLayout={page.setLayout}
          onCreate={() => openCreate()}
        />
        <CrossfadeStack view={page.view}>
          <IssuesContent page={page} />
        </CrossfadeStack>
      </PageBody>
      <CreateIssueDialog
        open={page.createOpen}
        projects={page.projects}
        initialProjectId={page.createProjectId}
        initialStatus={page.createStatus}
        labelSuggestions={page.labels}
        people={page.people}
        onCreate={page.create}
        onClose={page.closeCreate}
      />
      <IssueSheet
        issue={page.selected}
        labelSuggestions={page.labels}
        people={page.people}
        projects={page.projects}
        actions={page.actions}
        onClose={page.closeSheet}
        onViewRun={page.viewRun}
      />
    </div>
  );
}
