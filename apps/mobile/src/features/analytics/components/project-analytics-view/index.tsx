import { ChartBarIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";

import { useProjectAnalytics } from "../../hooks/use-project-analytics";
import { ANALYTICS_COPY } from "../../utils/content";
import ProjectOverview from "../project-overview";
import RangeTabs from "../range-tabs";
import AnalyticsSkeleton from "../skeleton";

export type ProjectAnalyticsViewProps = { id: string; days?: string };

const ProjectAnalyticsView = ({ id, days }: ProjectAnalyticsViewProps) => {
  const screen = useProjectAnalytics(id, days);
  const header = <Header title={screen.title} subtitle={ANALYTICS_COPY.projectSubtitle} onBack={screen.nav.back} />;

  if (!screen.sandbox) {
    return (
      <Screen header={header}>
        <EmptyState loading title={ANALYTICS_COPY.loading} />
      </Screen>
    );
  }

  return (
    <Screen header={header} refreshing={screen.refreshing} onRefresh={screen.refresh} testID="project-analytics-screen">
      <RangeTabs range={screen.range} />
      {screen.error ? (
        <Notice
          tone="danger"
          title={ANALYTICS_COPY.errorTitle}
          message={screen.error}
          actionLabel={ANALYTICS_COPY.retry}
          onAction={screen.retry}
        />
      ) : null}
      {screen.loading ? (
        <AnalyticsSkeleton />
      ) : screen.view && !screen.view.hasUsage && !screen.stale ? (
        <EmptyState icon={ChartBarIcon} title={ANALYTICS_COPY.rangeEmptyTitle} message={ANALYTICS_COPY.rangeEmptyMessage} />
      ) : screen.view ? (
        <ProjectOverview
          view={screen.view}
          days={screen.range.days}
          stale={screen.stale}
          sessionPress={screen.nav.sessionPress}
          sessionsLoading={screen.sessionsLoading}
          sessionsError={screen.sessionsError}
          onRetrySessions={screen.retrySessions}
        />
      ) : null}
    </Screen>
  );
};

export default ProjectAnalyticsView;
