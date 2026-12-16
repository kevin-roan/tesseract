import { useLocalSearchParams } from "expo-router";
import { KanbanIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import ComposerBar from "@/features/chat/components/composer-bar";
import IssueActivity from "@/features/issues/components/issue-activity";
import IssueClaudePanel from "@/features/issues/components/issue-claude-panel";
import IssueEditor from "@/features/issues/components/issue-editor";
import IssueLabelsSheet from "@/features/issues/components/issue-labels-sheet";
import IssueProperties from "@/features/issues/components/issue-properties";
import { useIssueDetailScreen } from "@/features/issues/hooks/use-issue-detail-screen";
import { ISSUE_DETAIL_COPY } from "@/features/issues/utils/content";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function IssueScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const screen = useIssueDetailScreen(firstParam(params.id) ?? "");
  const { issue, composer } = screen;
  const header = <Header title={screen.identifier} onBack={screen.back} actions={screen.headerActions} />;

  if (!issue) {
    return (
      <Screen header={header}>
        {screen.missing ? (
          <EmptyState icon={KanbanIcon} title={ISSUE_DETAIL_COPY.missingTitle} message={ISSUE_DETAIL_COPY.missingMessage} />
        ) : screen.error ? (
          <EmptyState
            icon={KanbanIcon}
            title={ISSUE_DETAIL_COPY.failedTitle}
            message={screen.error}
            actionLabel={ISSUE_DETAIL_COPY.retry}
            onAction={screen.retry}
          />
        ) : (
          <EmptyState loading title={ISSUE_DETAIL_COPY.loading} />
        )}
      </Screen>
    );
  }

  return (
    <Screen
      avoidKeyboard
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      testID="issue-screen"
      header={header}
      footer={
        <ComposerBar
          value={composer.text}
          onChangeText={composer.setText}
          placeholder={composer.placeholder}
          primary="send"
          onPrimary={composer.send}
          primaryDisabled={!composer.canSend}
          busy={composer.sending}
          sendLabel={ISSUE_DETAIL_COPY.send}
          testID="issue-composer"
        />
      }
    >
      <IssueEditor issue={issue} identifier={screen.identifier} title={screen.title} description={screen.description} />
      {screen.actionError ? <Notice tone="danger" message={screen.actionError} /> : null}
      <IssueClaudePanel claude={screen.claude} />
      <IssueProperties properties={screen.properties} />
      <IssueActivity comments={screen.comments} loading={screen.commentsLoading} onOpenRun={screen.openRun} />
      {composer.error ? <Notice tone="danger" message={composer.error} /> : null}
      <IssueLabelsSheet state={screen.labelsSheet} />
    </Screen>
  );
}
