import { Icon } from "../../../components/Icon";
import { Text } from "../../../components/Text";
import type { ChatGroup } from "../../../features/overview/chats-types";
import { ProjectMark } from "./ProjectChip";
import styles from "./Chats.module.css";

export interface ChatGroupHeaderProps {
  group: ChatGroup;
  id: string;
}

export function ChatGroupHeader({ group, id }: ChatGroupHeaderProps) {
  return (
    <div className={styles.groupHeader}>
      {group.project ? <ProjectMark project={group.project} /> : group.icon ? <Icon name={group.icon} color="text-secondary" /> : null}
      <Text as="h4" variant="label" redact={group.project !== null} className={styles.groupTitle}>
        <span id={id}>{group.label}</span>
      </Text>
      <Text variant="caption" color="text-tertiary" tabular>
        {String(group.items.length)}
      </Text>
    </div>
  );
}
