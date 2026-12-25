import { SpeakButton } from "../../../features/speech";
import { ForkButton } from "./ForkButton";
import { ReplyCopy } from "./ReplyCopy";
import styles from "./RunTimeline.module.css";

export interface ReplyActionsProps {
  /** The run the reply belongs to, or the message it is in a `sessionId`. */
  id: string;
  /** The chat outside Tesseract the reply is from. */
  sessionId?: string;
  text: string | null | undefined;
  /** Starts a new chat from this turn; left out where that is not possible. */
  onFork?: () => void;
}

export function ReplyActions({ id, sessionId, text, onFork }: ReplyActionsProps) {
  const reply = text?.trim() ? text : null;
  if (!reply && !onFork) return null;
  return (
    <div className={styles.replyActions}>
      {reply ? (
        <>
          <ReplyCopy text={reply} />
          <SpeakButton id={id} sessionId={sessionId} text={reply} className={styles.replySpeak} />
        </>
      ) : null}
      {onFork ? <ForkButton onFork={onFork} /> : null}
    </div>
  );
}
