import { useMemo } from "react";
import { View } from "react-native";

import Header from "@/components/ui/header";
import Menu from "@/components/ui/menu";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";
import { CONVERSATION_COPY } from "@/features/chat/utils/content";
import ForkedFrom from "@/features/chats/components/forked-from";
import DiffView from "@/features/diff/components/diff-view";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useAgentRunScreen } from "../../hooks/use-agent-run-screen";
import { runTabs } from "../../utils/run-feed";
import RunFeed from "../run-feed";
import RunFooter from "../run-footer";
import createStyles from "./styles";

export type AgentRunViewProps = {
  runId: string;
  /** Follows the chat to its next turn; by default the route's `id` param changes in place. */
  onSwitch?: (id: string) => void;
};

const AgentRunView = ({ runId, onSwitch }: AgentRunViewProps) => {
  const { styles } = useThemeStyles(createStyles);
  const screen = useAgentRunScreen(runId, onSwitch);
  const { run, changes } = screen;
  const tabs = useMemo(() => runTabs(changes.count), [changes.count]);
  const syncItems = useMemo(
    () => screen.syncMenu.options.map(({ id, label, icon, disabled, ...rest }) => ({ id, label, icon, disabled, detail: "description" in rest ? rest.description : undefined })),
    [screen.syncMenu.options],
  );

  return (
    <Screen
      scroll={false}
      header={
        <>
          <Header
            title={screen.title}
            subtitle={[screen.badge?.label, screen.model].filter(Boolean).join(" · ") || undefined}
            note={<ForkedFrom origin={screen.forkedFrom} onOpen={screen.nav.agentRun} />}
            tone={screen.badge?.tone}
            live={screen.running}
            onBack={screen.nav.back}
            actions={screen.headerActions}
          />
          {run?.projectId ? (
            <View style={styles.tabs}>
              <PillTabs options={tabs} value={screen.tab} onChange={screen.setTab} testID="run-tabs" />
            </View>
          ) : null}
        </>
      }
      footer={
        screen.tab === "agent" && (screen.question || screen.showComposer) ? <RunFooter screen={screen} /> : undefined
      }
    >
      {run && screen.tab === "changes" ? (
        <DiffView
          rows={changes.rows}
          loading={changes.loading}
          error={changes.error}
          empty={changes.empty}
          emptyMessage={CONVERSATION_COPY.noChangesMessage}
          truncated={changes.truncated}
          refreshing={changes.refreshing}
          onRefresh={changes.refresh}
          onToggle={changes.toggle}
          testID="run-changes"
        />
      ) : (
        <RunFeed screen={screen} />
      )}
      <Menu
        visible={screen.syncMenu.visible}
        title={CONVERSATION_COPY.syncTitle}
        items={syncItems}
        onSelect={screen.syncMenu.onSelect}
        onClose={screen.syncMenu.onClose}
        onDismissed={screen.syncMenu.onDismissed}
        testID="sync-menu"
      />
      <Menu {...screen.toolsMenu} testID="run-tools" />
    </Screen>
  );
};

export default AgentRunView;
