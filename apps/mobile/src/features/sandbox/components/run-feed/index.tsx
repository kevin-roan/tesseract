import { useCallback, useMemo, useRef } from "react";
import { FlatList, View, type ListRenderItem } from "react-native";
import { ArrowDownIcon, SparkleIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import IconButton from "@/components/ui/icon-button";
import Notice from "@/components/ui/notice";
import EarlierTurn from "@/features/chat/components/earlier-turn";
import RunMessage from "@/features/chat/components/run-message";
import { CONVERSATION_COPY } from "@/features/chat/utils/content";
import { useStickToBottom } from "@/hooks/use-stick-to-bottom";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { AgentRunScreenState } from "../../hooks/use-agent-run-screen";
import { runFeed, type FeedItem } from "../../utils/run-feed";
import ActivityGroup from "../activity-group";
import AgentEvent from "../agent-event";
import Outcome from "./outcome";
import createStyles from "./styles";

export type RunFeedProps = { screen: AgentRunScreenState };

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

/** A chat's messages, following the newest one until the user scrolls away. */
const RunFeed = ({ screen }: RunFeedProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { run, history, origin, transcript } = screen;
  const listRef = useRef<FlatList<FeedItem>>(null);
  const getScrollable = useCallback(() => listRef.current, []);
  const { following, scrollProps, jumpToEnd } = useStickToBottom(getScrollable);
  const feed = useMemo(() => (run && !screen.cleared ? runFeed(history, run, transcript, origin) : []), [history, run, transcript, origin, screen.cleared]);

  if (!run) {
    return screen.loadError ? (
      <EmptyState
        icon={SparkleIcon}
        title={CONVERSATION_COPY.loadFailed}
        message={screen.loadError}
        actionLabel={CONVERSATION_COPY.tryAgain}
        onAction={screen.retry}
      />
    ) : (
      <EmptyState loading title={CONVERSATION_COPY.loading} />
    );
  }

  return (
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
  );
};

export default RunFeed;
