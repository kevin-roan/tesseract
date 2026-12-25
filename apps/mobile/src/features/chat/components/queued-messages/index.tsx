import { View } from "react-native";
import { ClockIcon, XIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import BrainChips from "@/features/brain/components/brain-chips";
import AttachmentTray from "@/features/attachments/components/attachment-tray";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { QueuedMessage } from "../../store/queue-store";
import { COMPOSER_COPY, queuedLabel } from "../../utils/content";
import createStyles from "./styles";

export type QueuedMessagesProps = {
  messages: readonly QueuedMessage[];
  onRemove: (id: string) => void;
};

/** Messages stacked while Claude works; they go out one at a time, each once the run before it ends. */
const QueuedMessages = ({ messages, onRemove }: QueuedMessagesProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  if (messages.length === 0) return null;

  return (
    <View style={styles.card} testID="queued-messages">
      <View style={styles.heading}>
        <ClockIcon size={IconSize.xs} color={theme.colors.textTertiary} />
        <Text variant="caption" color="textTertiary">
          {queuedLabel(messages.length)}
        </Text>
      </View>
      {messages.map((message) => (
        <View key={message.id} style={styles.row}>
          <View style={styles.body}>
            {message.brainContexts ? <BrainChips contexts={message.brainContexts} /> : null}
            <AttachmentTray items={message.attachments} />
            <Text variant="bodySmall" numberOfLines={2}>
              {message.prompt}
            </Text>
          </View>
          <IconButton compact icon={XIcon} label={COMPOSER_COPY.removeQueued} onPress={() => onRemove(message.id)} />
        </View>
      ))}
    </View>
  );
};

export default QueuedMessages;
