import { memo } from "react";
import { View } from "react-native";
import { TerminalIcon } from "phosphor-react-native";

import IconTile from "@/components/ui/icon-tile";

import Row from "@/components/ui/row";
import SelectionMark from "@/components/ui/selection-mark";
import StatusDot from "@/components/ui/status-dot";
import { frameworkIcon } from "@/features/sandbox/utils/icons";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { CHATS_TAB_COPY } from "../../utils/content";
import { CONVERSATION_TONES, type Conversation, type ConversationState } from "../../utils/conversations";
import createStyles from "./styles";

export type ConversationRowProps = {
  item: Conversation;
  detail: string;
  age: string;
  /** The project's framework logo, as on the desktop app; a terminal shows a terminal. */
  framework?: string;
  onOpen: (item: Conversation) => void;
  /** Long press: the chat's menu, or a toggle while selecting. */
  onLongPress?: (item: Conversation) => void;
  /** Select mode: a check mark instead of the attention dot. */
  selecting?: boolean;
  selected?: boolean;
  disabled?: boolean;
};

type GlyphProps = { state: ConversationState; terminal: boolean; framework?: string };

const Glyph = ({ state, terminal, framework }: GlyphProps) => (
  <IconTile
    icon={terminal ? TerminalIcon : frameworkIcon(framework)}
    tone={state === "failed" ? "danger" : terminal ? "neutral" : "info"}
    weight={state === "running" ? "fill" : "duotone"}
    badge={
      state === "running" ? (
        <StatusDot tone={CONVERSATION_TONES.running} live size="sm" label={CHATS_TAB_COPY.running} />
      ) : state === "failed" ? (
        <StatusDot tone="danger" size="sm" />
      ) : undefined
    }
  />
);

const ConversationRow = ({ item, detail, age, framework, onOpen, onLongPress, selecting = false, selected = false, disabled = false }: ConversationRowProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.frame}>
      <Row
        title={item.title}
        subtitle={detail}
        meta={age}
        leading={<Glyph state={item.state} terminal={item.terminal} framework={framework} />}
        trailing={
          selecting ? (
            <SelectionMark selected={selected} testID={`chat-${item.id}-mark`} />
          ) : item.attention ? (
            <StatusDot tone="warning" label={CHATS_TAB_COPY.attention} />
          ) : undefined
        }
        selected={selected}
        disabled={disabled}
        accessibilityLabel={[item.title, item.attention ? CHATS_TAB_COPY.attention : null, item.state, detail, age].filter(Boolean).join(", ")}
        onPress={() => onOpen(item)}
        onLongPress={onLongPress ? () => onLongPress(item) : undefined}
        accessibilityHint={onLongPress && !selecting ? CHATS_TAB_COPY.menuHint : undefined}
        testID={`chat-${item.id}`}
      />
    </View>
  );
};

export default memo(ConversationRow);
