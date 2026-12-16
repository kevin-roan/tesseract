import { CopyButton } from "../../../components/CopyButton";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import styles from "./RunTimeline.module.css";

export interface ReplyCopyProps {
  text: string | null | undefined;
}

/** Copies Claude's reply as written, markdown included. */
export function ReplyCopy({ text }: ReplyCopyProps) {
  if (!text?.trim()) return null;
  return <CopyButton text={text} copyLabel={CONVERSATION_LABELS.copyReply} copiedLabel={CONVERSATION_LABELS.codeCopied} className={styles.replyCopy} />;
}
