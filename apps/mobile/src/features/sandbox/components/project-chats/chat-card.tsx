import { memo } from "react";
import { View } from "react-native";

import Card from "@/components/ui/card";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import { NEEDS_ME_COPY } from "@/features/chat/utils/content";
import { formatTokens } from "@/features/home/utils/tokens";
import ConversationStatusIcon from "@/features/chats/components/conversation-status-icon";
import NeedsMeBadge from "@/features/chats/components/needs-me-badge";
import ForkedFrom from "@/features/chats/components/forked-from";
import { CONVERSATION_TONES, type Conversation } from "@/features/chats/utils/conversations";
import { forkText } from "@/features/chats/utils/forks";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors } from "@/lib/tone";

import { formatRelativeTime } from "../../utils/format";
import { PROJECT_COPY } from "../../utils/project-content";
import createStyles from "./styles";

export type ChatCardProps = {
  item: Conversation;
  now: number;
  onOpen: (item: Conversation) => void;
};

const ChatCard = ({ item, now, onOpen }: ChatCardProps) => {
  const { styles } = useThemeStyles(createStyles);
  const running = item.state === "running";
  const tone = CONVERSATION_TONES[item.state];
  const state = PROJECT_COPY.chatStates[item.state];
  const age = formatRelativeTime(item.updatedAt, now);
  const tokens = item.tokens === null ? null : `${formatTokens(item.tokens)} tokens`;
  const meta = [age, tokens].filter(Boolean).join(" · ");

  return (
    <Card
      padded={false}
      style={[styles.card, running && styles.running, item.needsMe && styles.needsMe]}
      onPress={() => onOpen(item)}
      accessibilityLabel={[item.title, state, item.needsMe ? NEEDS_ME_COPY.label : null, item.attention ? PROJECT_COPY.chatAttention : null, item.fork ? forkText(item.fork) : null, meta].filter(Boolean).join(", ")}
      testID={`project-chat-${item.id}`}
    >
      <View style={styles.head}>
        <ConversationStatusIcon state={item.state} />
        <View style={styles.body}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {item.title}
          </Text>
          <View style={styles.status}>
            {state ? (
              <Text variant="caption" color={ToneColors[tone].foreground} numberOfLines={1}>
                {state}
              </Text>
            ) : null}
            <Text variant="caption" color="textTertiary" numberOfLines={1}>
              {state ? `· ${meta}` : meta}
            </Text>
          </View>
          <ForkedFrom origin={item.fork} />
        </View>
        {item.needsMe ? <NeedsMeBadge /> : null}
        {item.attention ? <StatusDot tone="warning" label={PROJECT_COPY.chatAttention} /> : null}
      </View>
      {item.preview ? (
        <Text variant="bodySmall" color="textSecondary" numberOfLines={2}>
          {item.preview}
        </Text>
      ) : null}
    </Card>
  );
};

export default memo(ChatCard);
