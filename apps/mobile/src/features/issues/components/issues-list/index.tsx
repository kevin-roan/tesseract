import { KanbanIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import { SkeletonRows } from "@/components/ui/skeleton";
import Text from "@/components/ui/text";
import OptionMenu from "@/features/sandbox/components/option-menu";

import type { useProjectIssuesScreen } from "../../hooks/use-project-issues-screen";
import { ISSUES_COPY } from "../../utils/content";
import { FILTER_SEGMENTS } from "../../utils/options";
import CreateIssueSheet from "../create-issue-sheet";
import IssueGroup from "../issue-group";

export type IssuesListProps = {
  screen: ReturnType<typeof useProjectIssuesScreen>;
};

const IssuesList = ({ screen }: IssuesListProps) => (
  <>
    {screen.loading ? (
      <SkeletonRows count={4} />
    ) : screen.error ? (
      <Notice
        tone="danger"
        title={ISSUES_COPY.failedTitle}
        message={screen.error}
        actionLabel={ISSUES_COPY.retry}
        onAction={screen.retry}
      />
    ) : screen.noProjects ? (
      <EmptyState icon={KanbanIcon} title={ISSUES_COPY.noProjectsTitle} message={ISSUES_COPY.noProjectsMessage} />
    ) : screen.total === 0 ? (
      <EmptyState
        icon={KanbanIcon}
        title={ISSUES_COPY.emptyTitle}
        message={screen.everyProject ? ISSUES_COPY.emptyAllMessage : ISSUES_COPY.emptyMessage}
        actionLabel={ISSUES_COPY.newIssue}
        onAction={screen.newIssue}
      />
    ) : (
      <>
        <PillTabs options={FILTER_SEGMENTS} value={screen.filter} onChange={screen.setFilter} />
        {screen.actionError ? <Notice tone="danger" message={screen.actionError} /> : null}
        {screen.groups.length === 0 ? (
          <Text variant="bodySmall" color="textSecondary" testID="issues-filter-empty">
            {ISSUES_COPY.emptyFiltered}
          </Text>
        ) : (
          screen.groups.map((group) => (
            <IssueGroup
              key={group.status}
              group={group}
              collapsed={screen.isCollapsed(group.status)}
              onToggle={() => screen.toggleGroup(group.status)}
              onOpen={(issue) => screen.open(issue.id)}
              onLongPress={screen.changeStatus}
            />
          ))
        )}
      </>
    )}
    <OptionMenu {...screen.statusSheet} testID="issue-status-sheet" />
    <CreateIssueSheet state={screen.form} />
  </>
);

export default IssuesList;
