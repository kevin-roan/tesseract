import { Icon } from "../../components/Icon";
import { Spinner } from "../../components/Spinner";
import { Text } from "../../components/Text";
import { CAPSULE } from "./constants";
import { CAPSULE_LABELS } from "./labels";
import { useChatCapsule } from "./use-chat-capsule";
import styles from "./ChatCapsule.module.css";

export interface ChatCapsuleProps {
  hasDraft: boolean;
  onOpen(): void;
}

/** The minimized floating chat: drag it by the grip, click the rest to open the chat. */
export function ChatCapsule({ hasDraft, onOpen }: ChatCapsuleProps) {
  const { value, tone } = useChatCapsule(hasDraft);
  return (
    <div className={styles.capsule} data-tone={tone}>
      <span className={`${styles.grip} to-drag`} title={CAPSULE_LABELS.move}>
        <Icon name="grip" size={CAPSULE.gripIcon} />
      </span>
      <button type="button" className={`${styles.open} to-no-drag`} aria-label={CAPSULE_LABELS.open(value)} title={CAPSULE_LABELS.openHint} onClick={onOpen}>
        {tone === "working" ? <Spinner size={CAPSULE.icon} /> : <Icon name={tone === "waiting" ? "notifications" : "chat"} size={CAPSULE.icon} />}
        <Text variant="label" tabular className={styles.value}>
          {value}
        </Text>
      </button>
    </div>
  );
}
