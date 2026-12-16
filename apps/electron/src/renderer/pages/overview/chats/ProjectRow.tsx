import { ActionButton } from "../../../components/ActionButton";
import { Icon } from "../../../components/Icon";
import { Row } from "../../../components/Row";
import { Text } from "../../../components/Text";
import type { ProjectRowItem } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { ProjectMark } from "./ProjectChip";
import styles from "./Chats.module.css";

export interface ProjectRowProps {
  item: ProjectRowItem;
  onOpen(id: string | null): void;
  onShowChats(id: string | null): void;
}

export function ProjectRow({ item, onOpen, onShowChats }: ProjectRowProps) {
  const id = item.project.id;
  return (
    <Row
      className={styles.row}
      label={item.project.name}
      onActivate={item.openable ? () => onOpen(id) : () => onShowChats(id)}
      hoverActions={item.chats ? <ActionButton size="sm" variant="flat" icon="chat" label={L.showChats} onClick={() => onShowChats(id)} /> : null}
    >
      <ProjectMark project={item.project} />
      <span className={styles.rowMain}>
        <Text variant="body" redact className={styles.rowTitle}>
          {item.project.name}
        </Text>
        {item.confidential ? <Icon name="confidential" color="text-tertiary" label={L.confidential} /> : null}
        <Text variant="bodySmall" color="text-tertiary" className={styles.rowPreview}>
          {item.framework}
        </Text>
      </span>
      {item.attention ? <span className={styles.attentionCount}>{L.projectAttention(item.attention)}</span> : null}
      {item.running ? (
        <Text variant="caption" color="info" tabular className={styles.rowStat}>
          {L.projectRunning(item.running)}
        </Text>
      ) : null}
      <Text variant="caption" color="text-secondary" tabular className={styles.rowStat}>
        {L.projectChats(item.chats)}
      </Text>
      <Text variant="caption" color="text-tertiary" tabular className={styles.rowTime}>
        {item.lastActive || L.neverUsed}
      </Text>
    </Row>
  );
}
