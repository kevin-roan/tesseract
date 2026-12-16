import { SparkleIcon, UsersIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import ClaudeAccountList from "@/features/claude-account/components/claude-account-list";
import ClaudeStatusCard from "@/features/claude-account/components/claude-status-card";
import { useClaudeAccountScreen } from "@/features/claude-account/hooks/use-claude-account-screen";
import { CLAUDE_ACCOUNTS_COPY } from "@/features/claude-account/utils/accounts";

export default function ClaudeAccountScreen() {
  const screen = useClaudeAccountScreen();

  return (
    <Screen
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      header={<Header title={CLAUDE_ACCOUNTS_COPY.screenTitle} subtitle={CLAUDE_ACCOUNTS_COPY.screenSubtitle} onBack={screen.back} />}
    >
      {screen.defaultError ? <Notice tone="danger" message={screen.defaultError} /> : null}
      {screen.accountsLoading ? (
        <ListSection title={CLAUDE_ACCOUNTS_COPY.accountsTitle} loading />
      ) : screen.accounts ? (
        <ClaudeAccountList
          title={CLAUDE_ACCOUNTS_COPY.accountsTitle}
          rows={screen.accounts}
          onSelect={screen.selectDefault}
          footnote={CLAUDE_ACCOUNTS_COPY.accountsFootnote}
        />
      ) : screen.accountsUnsupported ? (
        <Notice tone="warning" message={CLAUDE_ACCOUNTS_COPY.unsupported} />
      ) : screen.accountsError ? (
        <EmptyState
          compact
          icon={UsersIcon}
          title={CLAUDE_ACCOUNTS_COPY.accountsFailed}
          message={screen.accountsError}
          actionLabel={CLAUDE_ACCOUNTS_COPY.retry}
          onAction={screen.retryAccounts}
        />
      ) : null}
      {screen.view ? (
        <ClaudeStatusCard title={CLAUDE_ACCOUNTS_COPY.statusTitle} view={screen.view} />
      ) : screen.error ? (
        <EmptyState
          compact
          icon={SparkleIcon}
          title={CLAUDE_ACCOUNTS_COPY.statusFailed}
          message={screen.error}
          actionLabel={CLAUDE_ACCOUNTS_COPY.retry}
          onAction={screen.retry}
        />
      ) : (
        <EmptyState compact loading title={CLAUDE_ACCOUNTS_COPY.statusLoading} />
      )}
      <Notice tone="info" {...screen.hostNotice} />
    </Screen>
  );
}
