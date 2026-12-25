import { useCallback, useRef } from "react";
import { FlatList, StyleSheet, View, type ListRenderItem } from "react-native";
import { ArrowDownIcon } from "phosphor-react-native";
import type { SessionMessage } from "@tesseract/protocol";

import Markdown from "@/components/markdown";
import ReferencedImages from "@/features/attachments/components/referenced-images";
import EmptyState from "@/components/ui/empty-state";
import IconButton from "@/components/ui/icon-button";
import Spinner from "@/components/ui/spinner";
import Text from "@/components/ui/text";
import Notice from "@/components/ui/notice";
import ReplyCopy from "@/features/chat/components/reply-copy";
import RunMessage from "@/features/chat/components/run-message";
import { describeError } from "@/features/sandbox/utils/errors";
import { useStickToBottom } from "@/hooks/use-stick-to-bottom";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useSessionMessages } from "../../hooks/use-session-messages";
import { CHATS_SCREEN_COPY } from "../../utils/content";
import createStyles from "./styles";

export type SessionTranscriptProps = {
  sessionId: string;
  /** Shown when the computer cannot send the whole conversation. */
  preview: string | null;
  error: string | null;
  /** Claude is working on this chat right now. */
  active?: boolean;
};

const toolStyles = StyleSheet.create({ turn: { gap: 4 } });

const keyOf = (message: SessionMessage) => message.id;

const renderItem: ListRenderItem<SessionMessage> = ({ item }) =>
  item.role === "user" ? (
    <RunMessage run={{ prompt: item.text, attachments: [], startedAt: item.at }} />
  ) : (
    <View style={toolStyles.turn}>
      {item.text ? <Markdown color="bubbleAssistantText">{item.text}</Markdown> : null}
      <ReferencedImages text={item.text} />
      {/* Controllers older than tool summaries send none. */}
      {(item.tools ?? []).map((tool, index) => (
        <Text key={`${item.id}:${index}`} variant="caption" color="textTertiary" numberOfLines={2}>
          {tool}
        </Text>
      ))}
      <ReplyCopy text={item.text} testID={`session-${item.id}-copy`} />
    </View>
  );

/** The whole conversation of a chat that was not started from the app. */
const SessionTranscript = ({ sessionId, preview, error, active = false }: SessionTranscriptProps) => {
  const { styles } = useThemeStyles(createStyles);
  const conversation = useSessionMessages(sessionId, { refetchInterval: active ? 3000 : undefined });
  const listRef = useRef<FlatList<SessionMessage>>(null);
  const getScrollable = useCallback(() => listRef.current, []);
  const { following, scrollProps, jumpToEnd } = useStickToBottom(getScrollable);

  if (conversation.isLoading) return <EmptyState loading title={CHATS_SCREEN_COPY.loading} />;

  const unsupported = conversation.error && "status" in conversation.error && conversation.error.status === 404;

  return (
    <View style={styles.body}>
      <FlatList
        ref={listRef}
        data={conversation.data?.messages ?? []}
        keyExtractor={keyOf}
        renderItem={renderItem}
        {...scrollProps}
        scrollEventThrottle={32}
        initialNumToRender={20}
        windowSize={11}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <>
            {error ? <Notice tone="warning" message={error} /> : null}
            {conversation.error ? (
              <Notice tone="warning" message={unsupported ? CHATS_SCREEN_COPY.previewOnly : describeError(conversation.error)} />
            ) : null}
            {conversation.data?.truncated ? <Notice tone="neutral" message={CHATS_SCREEN_COPY.earlierHidden} /> : null}
          </>
        }
        ListFooterComponent={
          <>
            {!conversation.data && preview ? <Markdown color="bubbleAssistantText">{preview}</Markdown> : null}
            {active ? (
              <View style={styles.working} testID="session-working">
                <Spinner label={CHATS_SCREEN_COPY.working} />
                <Text variant="caption" color="textSecondary">
                  {CHATS_SCREEN_COPY.working}
                </Text>
              </View>
            ) : null}
          </>
        }
        testID="session-feed"
      />
      {following ? null : (
        <View style={styles.jump}>
          <IconButton variant="filled" icon={ArrowDownIcon} label={CHATS_SCREEN_COPY.jump} onPress={jumpToEnd} />
        </View>
      )}
    </View>
  );
};

export default SessionTranscript;
