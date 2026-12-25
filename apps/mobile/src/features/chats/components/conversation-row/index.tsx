import { memo } from "react";
import { View } from "react-native";

import Row from "@/components/ui/row";
import SelectionMark from "@/components/ui/selection-mark";
import StatusDot from "@/components/ui/status-dot";
import { NEEDS_ME_COPY } from "@/features/chat/utils/content";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { CHATS_TAB_COPY } from "../../utils/content";
import type { Conversation } from "../../utils/conversations";
import { forkText } from "../../utils/forks";
import ConversationStatusIcon from "../conversation-status-icon";
import ForkedFrom from "../forked-from";
import NeedsMeBadge from "../needs-me-badge";
import createStyles from "./styles";

export type ConversationRowProps = {
  item: Conversation;
  detail: string;
  age: string;
  onOpen: (item: Conversation) => void;
  /** Long press: the chat's menu, or a toggle while selecting. */
  onLongPress?: (item: Conversation) => void;
  /** Select mode: a check mark instead of the attention dot. */
  selecting?: boolean;
  selected?: boolean;
  disabled?: boolean;
};

const ConversationRow = ({ item, detail, age, onOpen, onLongPress, selecting = false, selected = false, disabled = false }: ConversationRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.frame}>
      <Row
        title={item.title}
        subtitle={detail}
        note={<ForkedFrom origin={item.fork} />}
        meta={age}
        leading={<ConversationStatusIcon state={item.state} />}
        trailing={
          selecting ? (
            <SelectionMark selected={selected} testID={`chat-${item.id}-mark`} />
          ) : item.needsMe || item.attention ? (
            <>
              {item.needsMe ? <NeedsMeBadge /> : null}
              {item.attention ? <StatusDot tone="warning" label={CHATS_TAB_COPY.attention} /> : null}
            </>
          ) : undefined
        }
        highlight={item.needsMe ? "success" : undefined}
        selected={selected}
        disabled={disabled}
        accessibilityLabel={[item.title, item.needsMe ? NEEDS_ME_COPY.label : null, item.attention ? CHATS_TAB_COPY.attention : null, item.state, detail, item.fork ? forkText(item.fork) : null, age].filter(Boolean).join(", ")}
        onPress={() => onOpen(item)}
        onLongPress={onLongPress ? () => onLongPress(item) : undefined}
        accessibilityHint={onLongPress && !selecting ? CHATS_TAB_COPY.menuHint : undefined}
        testID={`chat-${item.id}`}
      />
    </View>
  );
};

export default memo(ConversationRow);
