import { ChartBarIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";

import { useAnalyticsOverview } from "../../hooks/use-analytics-overview";
import { useAnalyticsScreen } from "../../hooks/use-analytics-screen";
import { ANALYTICS_COPY } from "../../utils/content";
import AnalyticsOverview from "../analytics-overview";
import KpiGrid from "../kpi-grid";
import RangeTabs from "../range-tabs";
import AnalyticsSkeleton from "../skeleton";

const AnalyticsView = () => {
  const screen = useAnalyticsScreen();
  const now = useAnalyticsOverview();
  const header = <Header title={ANALYTICS_COPY.title} subtitle={screen.sandbox?.name} onBack={screen.nav.back} />;

  if (!screen.sandbox) {
    return (
      <Screen header={header}>
        <EmptyState loading title={ANALYTICS_COPY.loading} />
      </Screen>
    );
  }

  return (
    <Screen header={header} refreshing={screen.refreshing} onRefresh={screen.refresh} testID="analytics-screen">
      <ListSection title={ANALYTICS_COPY.now} variant="plain">
        <KpiGrid items={now} testID="analytics-now" />
      </ListSection>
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
      ) : screen.empty ? (
        <EmptyState
          icon={ChartBarIcon}
          title={ANALYTICS_COPY.emptyTitle}
          message={ANALYTICS_COPY.emptyMessage}
          actionLabel={ANALYTICS_COPY.emptyAction}
          onAction={screen.nav.newAgentRun}
        />
      ) : screen.view ? (
        <AnalyticsOverview
          view={screen.view}
          stale={screen.stale}
          onProject={screen.openProject}
          sessionPress={screen.nav.sessionPress}
          sessionsLoading={screen.sessionsLoading}
          sessionsError={screen.sessionsError}
          onRetrySessions={screen.retrySessions}
        />
      ) : null}
    </Screen>
  );
};

export default AnalyticsView;
