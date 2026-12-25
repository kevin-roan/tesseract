import type { SessionMessage } from "@tesseract/protocol";
import { Fragment, memo, useMemo } from "react";
import { Text } from "../../../components/Text";
import { SESSION_LABELS } from "../../../features/agents/labels";
import { ReplyActions } from "./ReplyActions";
import { buildSessionTimeline } from "./session-timeline";
import { TimelineEntry } from "./TimelineEntry";
import styles from "./RunTimeline.module.css";

export interface SessionHistoryProps {
  sessionId: string;
  messages: readonly SessionMessage[];
  /** Older messages were left out. */
  truncated?: boolean;
}

/** The part of a chat that happened outside Tesseract, drawn like its own turns. */
function SessionHistoryView({ sessionId, messages, truncated = false }: SessionHistoryProps) {
  const items = useMemo(() => buildSessionTimeline(messages), [messages]);
  return (
    <div className={styles.turn}>
      {truncated ? (
        <Text variant="caption" color="text-tertiary">
          {SESSION_LABELS.truncated}
        </Text>
      ) : null}
      {items.map((item) => (
        <Fragment key={item.key}>
          <TimelineEntry item={item} />
          {item.kind === "text" ? <ReplyActions id={item.key} sessionId={sessionId} text={item.text} /> : null}
        </Fragment>
      ))}
    </div>
  );
}

export const SessionHistory = memo(SessionHistoryView);
