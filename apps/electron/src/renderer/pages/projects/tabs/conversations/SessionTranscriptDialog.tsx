import type { ClaudeSession } from "@tesseract/protocol";
import { useApiQuery } from "../../../../app/data";
import { describeError } from "../../../../app/connection";
import { DialogShell } from "../../../../components/DialogShell";
import { EmptyState } from "../../../../components/EmptyState";
import { MarkdownView } from "../../../../components/MarkdownView";
import { Text } from "../../../../components/Text";
import { CONVERSATIONS_LABELS as L } from "./labels";
import { sessionTitle } from "./model";
import styles from "./SessionTranscript.module.css";

export interface SessionTranscriptDialogProps {
  session: ClaudeSession;
  onClose(): void;
}

/** Read-only conversation of a chat that was started outside Tesseract. */
export function SessionTranscriptDialog({ session, onClose }: SessionTranscriptDialogProps) {
  const query = useApiQuery(["sessions", session.sessionId, "messages"], (api, signal) => api.sessionMessages(session.sessionId, { signal }), {
    refetchInterval: session.active ? 3000 : false,
  });
  const messages = query.data?.messages ?? [];
  return (
    <DialogShell title={sessionTitle(session)} onClose={onClose} width={720}>
      {query.isLoading ? (
        <EmptyState loading title={L.transcriptLoading} />
      ) : query.error ? (
        <EmptyState icon="warning" title={L.transcriptFailed} message={describeError(query.error)} />
      ) : messages.length === 0 ? (
        <EmptyState title={L.transcriptEmpty} />
      ) : (
        <div className={styles.feed}>
          {query.data?.truncated ? (
            <Text variant="caption" color="text-tertiary">
              {L.transcriptTruncated}
            </Text>
          ) : null}
          {messages.map((message) => (
            <div key={message.id} className={styles.message}>
              <Text variant="caption" color="text-tertiary">
                {message.role === "user" ? L.you : L.claude}
              </Text>
              <MarkdownView text={message.text} />
              {message.tools.map((tool, index) => (
                <Text key={`${message.id}:${index}`} variant="caption" color="text-tertiary">
                  {tool}
                </Text>
              ))}
            </div>
          ))}
        </div>
      )}
    </DialogShell>
  );
}
