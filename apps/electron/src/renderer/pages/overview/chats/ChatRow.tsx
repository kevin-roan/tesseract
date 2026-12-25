import { ForkedFrom } from "../../../components/ForkedFrom";
import { NeedsMeBadge } from "../../../components/NeedsMe";
import { RowActions } from "../../../components/RecordRow";
import { Row } from "../../../components/Row";
import { StatusBadge } from "../../../components/StatusBadge";
import { Text } from "../../../components/Text";
import { Icon } from "../../../components/Icon";
import { Tooltip } from "../../../components/Tooltip";
import { cx } from "../../../lib/cx";
import type { ChatRowItem } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { ChatStateGlyph } from "./ChatStateGlyph";
import { ProjectChip } from "./ProjectChip";
import { useChatActions, type ChatActionHandlers } from "./use-chat-actions";
import { TONE_COLORS } from "../../../theme/colors";
import styles from "./Chats.module.css";

export interface ChatRowProps extends ChatActionHandlers {
  item: ChatRowItem;
  showProject: boolean;
  onOpen(id: string): void;
}

export function ChatRow({ item, showProject, onOpen, archive, unarchive }: ChatRowProps) {
  const actions = useChatActions(item, { archive, unarchive });
  return (
    <Row
      className={cx(styles.row, item.needsMe && styles.needsMe)}
      label={item.title}
      onActivate={() => onOpen(item.id)}
      hoverActions={actions.length ? <RowActions actions={actions} /> : null}
    >
      <ChatStateGlyph state={item.state} label={item.stateLabel} />
      <span className={styles.rowMain}>
        <Text variant="body" redact className={styles.rowTitle}>
          {item.title}
        </Text>
        <ForkedFrom fork={item.fork} className={styles.fork} />
        {item.followUp ? <span className={styles.tag}>{L.followUp}</span> : null}
        <Text variant="bodySmall" color="text-tertiary" redact className={styles.rowPreview}>
          {item.preview}
        </Text>
      </span>
      {item.unseen ? <Icon name="status-todo" size={14} color={TONE_COLORS.info.fg} label={L.unseen} className={styles.unseen} /> : null}
      {item.needsMe ? <NeedsMeBadge /> : null}
      {item.attention ? <StatusBadge label={L.needsYou} tone="warning" icon="notifications" className={styles.attention} /> : null}
      {showProject ? <ProjectChip project={item.project} className={styles.rowProject} /> : null}
      <Text variant="caption" color="text-tertiary" tabular className={styles.rowMeta}>
        {item.meta}
      </Text>
      <Tooltip label={item.timeTitle} placement="top">
        <Text variant="caption" color="text-tertiary" tabular className={styles.rowTime}>
          {item.time}
        </Text>
      </Tooltip>
    </Row>
  );
}
