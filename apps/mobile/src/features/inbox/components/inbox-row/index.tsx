import { memo } from "react";
import { StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import type { InboxItem } from "@tesseract/protocol";

import Row from "@/components/ui/row";
import { useAppTheme } from "@/hooks/use-app-theme";
import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { INBOX_COPY } from "../../utils/content";
import { isUnread, needsAttention } from "../../utils/group";
import { inboxKindMeta } from "../../utils/kinds";
import { plainPreview } from "../../utils/preview";

export type InboxRowProps = {
  item: InboxItem;
  project: string | null;
  onPress: (item: InboxItem) => void;
  onLongPress?: (item: InboxItem) => void;
};

const InboxRow = ({ item, project, onPress, onLongPress }: InboxRowProps) => {
  const { colors } = useAppTheme();
  const meta = inboxKindMeta(item.kind);
  const unread = isUnread(item);
  const time = formatRelativeTime(item.updatedAt);
  const preview = item.body ? plainPreview(item.body) : "";

  return (
    <Row
      icon={meta.icon}
      iconColor={needsAttention(item) ? "warning" : unread ? "text" : "textTertiary"}
      title={project ?? meta.label}
      subtitle={preview || item.title}
      subtitleLines={2}
      meta={time}
      background={
        unread ? (
          <LinearGradient
            pointerEvents="none"
            colors={[`${colors.text}14`, `${colors.text}00`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : undefined
      }
      accessibilityLabel={[unread ? INBOX_COPY.unread : null, project, meta.label, item.title, item.body, time].filter(Boolean).join(", ")}
      accessibilityHint={onLongPress && unread ? INBOX_COPY.markHint : undefined}
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      testID={`inbox-item-${item.id}`}
    />
  );
};

export default memo(InboxRow);
