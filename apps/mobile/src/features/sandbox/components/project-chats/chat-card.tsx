import { memo } from "react";
import { View } from "react-native";
import { TerminalIcon } from "phosphor-react-native";
import type { Framework } from "@tesseract/protocol";

import Card from "@/components/ui/card";
import IconTile from "@/components/ui/icon-tile";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import { formatTokens } from "@/features/home/utils/tokens";
import { CONVERSATION_TONES, type Conversation } from "@/features/chats/utils/conversations";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors } from "@/lib/tone";

import { formatRelativeTime } from "../../utils/format";
import { frameworkIcon } from "../../utils/icons";
import { PROJECT_COPY } from "../../utils/project-content";
import createStyles from "./styles";

export type ChatCardProps = {
  item: Conversation;
  now: number;
  framework?: Framework;
  onOpen: (item: Conversation) => void;
};

const ChatCard = ({ item, now, framework, onOpen }: ChatCardProps) => {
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
      style={[styles.card, running && styles.running]}
      onPress={() => onOpen(item)}
      accessibilityLabel={[item.title, state, item.attention ? PROJECT_COPY.chatAttention : null, meta].filter(Boolean).join(", ")}
      testID={`project-chat-${item.id}`}
    >
      <View style={styles.head}>
        <IconTile
          icon={item.terminal ? TerminalIcon : frameworkIcon(framework ?? "unknown")}
          tone={item.state === "failed" ? "danger" : item.terminal ? "neutral" : "info"}
          weight={running ? "fill" : "duotone"}
          size="md"
          badge={running ? <StatusDot tone={tone} live size="sm" /> : undefined}
        />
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
        </View>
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
