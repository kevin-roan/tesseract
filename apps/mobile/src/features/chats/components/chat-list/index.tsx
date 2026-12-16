import type { ClaudeSession } from "@tesseract/protocol";

import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";

import { CHATS_SCREEN_COPY } from "../../utils/content";
import { conversationPlace } from "../../utils/conversations";
import SessionRow from "../session-row";

export type ChatListProps = {
  items: readonly ClaudeSession[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (session: ClaudeSession) => void;
  projectName: (projectId: string | null) => string | null;
};

const ChatList = ({ items, loading, error, onRetry, onOpen, projectName }: ChatListProps) => {
  if (error) {
    return <Notice tone="danger" title={CHATS_SCREEN_COPY.failed} message={error} actionLabel={CHATS_SCREEN_COPY.retry} onAction={onRetry} />;
  }
  if (!loading && items.length === 0) return null;

  return (
    <ListSection loading={loading}>
      {items.map((session) => (
        <SessionRow key={session.sessionId} session={session} project={conversationPlace(session, projectName)} onOpen={onOpen} />
      ))}
    </ListSection>
  );
};

export default ChatList;
