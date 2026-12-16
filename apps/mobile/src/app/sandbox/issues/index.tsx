import { useLocalSearchParams } from "expo-router";

import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import IssuesList from "@/features/issues/components/issues-list";
import { useProjectIssuesScreen } from "@/features/issues/hooks/use-project-issues-screen";
import { ISSUES_COPY } from "@/features/issues/utils/content";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function ProjectIssuesScreen() {
  const params = useLocalSearchParams<{ projectId: string }>();
  const screen = useProjectIssuesScreen(firstParam(params.projectId) ?? "");

  return (
    <Screen
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      testID="issues-screen"
      header={<Header title={ISSUES_COPY.title} subtitle={screen.projectName} onBack={screen.back} actions={screen.headerActions} />}
    >
      <IssuesList screen={screen} />
    </Screen>
  );
}
