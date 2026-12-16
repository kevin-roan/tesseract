import { memo } from "react";
import type { InboxItem } from "@tesseract/protocol";

import Row from "@/components/ui/row";
import StatusDot from "@/components/ui/status-dot";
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
      trailing={unread ? <StatusDot tone={needsAttention(item) ? "warning" : "info"} size="sm" /> : undefined}
      accessibilityLabel={[unread ? INBOX_COPY.unread : null, project, meta.label, item.title, item.body, time].filter(Boolean).join(", ")}
      accessibilityHint={onLongPress && unread ? INBOX_COPY.markHint : undefined}
      onPress={() => onPress(item)}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      testID={`inbox-item-${item.id}`}
    />
  );
};

export default memo(InboxRow);
