import { IconButton } from "../../../components/IconButton";
import { FORK_LABELS } from "../../../features/agents/labels";
import styles from "./RunTimeline.module.css";

export interface ForkButtonProps {
  onFork(): void;
}

export function ForkButton({ onFork }: ForkButtonProps) {
  return <IconButton icon="fork" label={FORK_LABELS.reply} size={24} className={styles.replyFork} onClick={onFork} />;
}
