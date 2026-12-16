import { ClockCounterClockwiseIcon } from "phosphor-react-native";

import Avatar from "@/components/ui/avatar";
import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import { useActivityScreen } from "@/features/sandbox/hooks/use-activity-screen";

import { ACTIVITY_COPY } from "../../utils/content";

const ActivityView = () => {
  const screen = useActivityScreen();
  return (
    <Screen
      header={<Header title={ACTIVITY_COPY.title} subtitle={ACTIVITY_COPY.subtitle} onBack={screen.back} />}
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
    >
      {screen.error ? (
        <Notice tone="danger" message={screen.error} actionLabel={ACTIVITY_COPY.retry} onAction={screen.retry} />
      ) : null}
      {screen.items.length > 0 ? (
        <ListSection testID="activity-feed">
          {screen.items.map((item) => (
            <Row
              key={item.id}
              leading={<Avatar name={item.actor} photo={item.photo} size="sm" />}
              title={`${item.actor} ${item.action} ${item.target}`}
              titleLines={2}
              subtitle={item.metrics?.map(({ label, value }) => `${label} ${value}`).join(" · ")}
              meta={item.timeAgo}
              onPress={item.onPress}
              testID={item.testID}
            />
          ))}
        </ListSection>
      ) : screen.error ? null : (
        <EmptyState
          loading={screen.loading}
          icon={ClockCounterClockwiseIcon}
          title={screen.loading ? ACTIVITY_COPY.loading : ACTIVITY_COPY.empty}
          message={screen.loading ? undefined : ACTIVITY_COPY.emptyMessage}
          actionLabel={screen.loading ? undefined : ACTIVITY_COPY.askClaude}
          onAction={screen.loading ? undefined : screen.askClaude}
        />
      )}
    </Screen>
  );
};

export default ActivityView;
