import { useCallback, useMemo, useRef } from "react";
import { FlatList, View, type ListRenderItem } from "react-native";
import { ArrowDownIcon, SparkleIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import IconButton from "@/components/ui/icon-button";
import Menu from "@/components/ui/menu";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Screen from "@/components/ui/screen";
import ChatComposer from "@/features/chat/components/chat-composer";
import EarlierTurn from "@/features/chat/components/earlier-turn";
import RunMessage from "@/features/chat/components/run-message";
import { COMPOSER_COPY, CONVERSATION_COPY } from "@/features/chat/utils/content";
import { useStickToBottom } from "@/hooks/use-stick-to-bottom";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useAgentRunScreen } from "../../hooks/use-agent-run-screen";
import { runFeed, runTabs, type FeedItem } from "../../utils/run-feed";
import ActivityGroup from "../activity-group";
import AgentEvent from "../agent-event";
import RunChanges from "../run-changes";
import Outcome from "./outcome";
import createStyles from "./styles";

export type AgentRunViewProps = {
  runId: string;
  /** Follows the chat to its next turn; by default the route's `id` param changes in place. */
  onSwitch?: (id: string) => void;
};

const keyOf = (item: FeedItem) => item.key;

const renderItem: ListRenderItem<FeedItem> = ({ item }) => {
  switch (item.kind) {
    case "origin":
      return <Notice tone="neutral" title={CONVERSATION_COPY.originTitle} message={CONVERSATION_COPY.originMessage(item.origin.title)} testID="run-origin" />;
    case "turn":
      return <EarlierTurn run={item.run} />;
    case "prompt":
      return <RunMessage run={item.run} />;
    case "text":
      return <AgentEvent event={item.event} />;
    case "activity":
      return <ActivityGroup activity={item} />;
  }
};

const AgentRunView = ({ runId, onSwitch }: AgentRunViewProps) => {
  const { styles } = useThemeStyles(createStyles);
  const screen = useAgentRunScreen(runId, onSwitch);
  const { run, composer, history, origin, transcript, changes } = screen;
  const listRef = useRef<FlatList<FeedItem>>(null);
  const getScrollable = useCallback(() => listRef.current, []);
  const { following, scrollProps, jumpToEnd } = useStickToBottom(getScrollable);
  const feed = useMemo(() => (run && !screen.cleared ? runFeed(history, run, transcript, origin) : []), [history, run, transcript, origin, screen.cleared]);
  const tabs = useMemo(() => runTabs(changes.length), [changes.length]);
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
        screen.showComposer && screen.tab === "agent" ? (
          <ChatComposer
            composer={composer}
            placeholder={screen.running ? COMPOSER_COPY.queuePlaceholder : COMPOSER_COPY.replyPlaceholder}
            queued={screen.queued}
            onStop={screen.cancel}
            testID="run-composer"
          />
        ) : undefined
      }
    >
      {!run ? (
        screen.loadError ? (
          <EmptyState
            icon={SparkleIcon}
            title={CONVERSATION_COPY.loadFailed}
            message={screen.loadError}
            actionLabel={CONVERSATION_COPY.tryAgain}
            onAction={screen.retry}
          />
        ) : (
          <EmptyState loading title={CONVERSATION_COPY.loading} />
        )
      ) : screen.tab === "changes" ? (
        <RunChanges changes={changes} error={screen.changesError} onRetry={screen.retryChanges} />
      ) : (
        <View style={styles.body}>
          <FlatList
            ref={listRef}
            data={feed}
            keyExtractor={keyOf}
            renderItem={renderItem}
            {...scrollProps}
            scrollEventThrottle={32}
            initialNumToRender={20}
            windowSize={11}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={styles.list}
            ListFooterComponent={screen.cleared ? null : <Outcome screen={screen} />}
            testID="run-feed"
          />
          {following ? null : (
            <View style={styles.jump}>
              <IconButton variant="filled" icon={ArrowDownIcon} label={CONVERSATION_COPY.jump} onPress={jumpToEnd} />
            </View>
          )}
        </View>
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
