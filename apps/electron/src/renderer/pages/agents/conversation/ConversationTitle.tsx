import { ForkedFrom, type ForkOrigin } from "../../../components/ForkedFrom";
import { Icon } from "../../../components/Icon";
import { Text } from "../../../components/Text";
import styles from "./Conversation.module.css";

export interface ConversationTitleProps {
  project: string;
  title: string;
  fork?: ForkOrigin | null;
  onOpenOrigin?: (() => void) | null;
}

/** "project › title", with where a forked chat came from below. */
export function ConversationTitle({ project, title, fork, onOpenOrigin }: ConversationTitleProps) {
  return (
    <div className={styles.headerText}>
      <div className={styles.headerLine}>
        <Text variant="label" color="text-secondary" className={styles.headerProject} title={project} redact>
          {project}
        </Text>
        {title ? <Icon name="caret-right" color="text-tertiary" className={styles.headerCaret} /> : null}
        <Text variant="label" className={styles.headerTitle} title={title}>
          {title}
        </Text>
      </div>
      <ForkedFrom fork={fork} onOpen={onOpenOrigin} />
    </div>
  );
}
