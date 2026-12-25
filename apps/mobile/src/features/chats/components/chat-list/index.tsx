import { useCallback } from "react";
import { FlatList, RefreshControl, StyleSheet, View, type ListRenderItem } from "react-native";
import type { ClaudeSession } from "@tesseract/protocol";

import Button from "@/components/ui/button";
import Card from "@/components/ui/card";
import Notice from "@/components/ui/notice";
import { SkeletonRows } from "@/components/ui/skeleton";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import { CHATS_SCREEN_COPY } from "../../utils/content";
import { conversationPlace } from "../../utils/conversations";
import type { ForkOrigin } from "../../utils/forks";
import SessionRow from "../session-row";

export type ChatListProps = {
  items: readonly ClaudeSession[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (session: ClaudeSession) => void;
  projectName: (projectId: string | null) => string | null;
  forkOf: (session: ClaudeSession) => ForkOrigin | null;
  /** Whether the user marked the chat to check later. */
  needsMe: (session: ClaudeSession) => boolean;
  refreshing: boolean;
  onRefresh: () => void;
  /** Switches between recent chats and all of them. */
  rangeLabel: string;
  onToggleRange: () => void;
};

const createStyles = ({ colors, spacing, gutter, maxContentWidth }: Theme) =>
  StyleSheet.create({
    content: {
      width: "100%",
      maxWidth: maxContentWidth,
      alignSelf: "center",
      paddingHorizontal: gutter,
      paddingVertical: spacing.base,
      gap: spacing.lg,
    },
    list: { flexGrow: 0, flexShrink: 1 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: spacing.lg },
  });

const keyOf = (session: ClaudeSession) => session.sessionId;

const ChatList = ({ items, loading, error, onRetry, onOpen, projectName, forkOf, needsMe, refreshing, onRefresh, rangeLabel, onToggleRange }: ChatListProps) => {
  const { theme, styles } = useThemeStyles(createStyles);

  const renderItem: ListRenderItem<ClaudeSession> = useCallback(
    ({ item }) => <SessionRow session={item} project={conversationPlace(item, projectName)} fork={forkOf(item)} needsMe={needsMe(item)} onOpen={onOpen} />,
    [projectName, forkOf, needsMe, onOpen],
  );
  const renderSeparator = useCallback(() => <View style={styles.divider} />, [styles]);

  if (error) {
    return (
      <View style={styles.content}>
        <Notice tone="danger" title={CHATS_SCREEN_COPY.failed} message={error} actionLabel={CHATS_SCREEN_COPY.retry} onAction={onRetry} />
      </View>
    );
  }

  return (
    <View style={[styles.content, styles.list]}>
      {loading || items.length > 0 ? (
        <Card padded={false} style={styles.list}>
          {loading ? (
            <SkeletonRows />
          ) : (
            <FlatList
              data={items}
              keyExtractor={keyOf}
              renderItem={renderItem}
              ItemSeparatorComponent={renderSeparator}
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={9}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.textSecondary} />}
              testID="chats-list"
            />
          )}
        </Card>
      ) : null}
      {loading ? null : <Button label={rangeLabel} variant="ghost" onPress={onToggleRange} testID="chats-range" />}
    </View>
  );
};

export default ChatList;
