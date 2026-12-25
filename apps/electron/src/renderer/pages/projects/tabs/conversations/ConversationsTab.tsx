import { isRecentChat, type AgentRun, type ClaudeSession } from "@tesseract/protocol";
import { ActionButton } from "../../../../components/ActionButton";
import { ListGroup } from "../../../../components/GroupBand";
import { KeyedList } from "../../../../components/KeyedList";
import { RecordRow } from "../../../../components/RecordRow";
import { useChatRange } from "../../../../features/agents/chat-range";
import { useSetChatRange } from "../../../../features/agents/hooks/use-chat-range";
import { useForkLookup } from "../../../../features/agents/hooks/use-fork-lookup";
import { useConversationsTab } from "./hooks/use-conversations-tab";
import { CONVERSATIONS_LABELS as L } from "./labels";
import { sessionNeedsMe } from "./model";
import { sessionRow } from "./rows";

export interface ConversationsTabProps {
  projectId: string;
  sessions: readonly ClaudeSession[] | null;
  runs: readonly AgentRun[];
}

export function ConversationsTab({ projectId, sessions, runs }: ConversationsTabProps) {
  const tab = useConversationsTab(projectId);
  const forkOf = useForkLookup();
  const range = useChatRange((state) => state.range);
  const setRange = useSetChatRange();
  const listed =
    range === "all" ? sessions : (sessions?.filter((session) => session.active || sessionNeedsMe(session, runs) || isRecentChat(session.startedAt, Date.now())) ?? null);
  return (
    <ListGroup
      icon="agents"
      title={L.list}
      count={listed?.length ?? null}
      actionLabel={L.newChat}
      onAction={tab.newChat}
      loading={sessions === null}
      loadingLabel={L.loading}
      empty={sessions?.length === 0}
      emptyLabel={L.empty}
    >
      <KeyedList
        divided
        label={L.list}
        items={listed ?? []}
        getKey={(session) => session.sessionId}
        renderItem={(session) => <RecordRow {...sessionRow(session, runs, forkOf, tab.openSession)} />}
      />
      {sessions?.length ? (
        <ActionButton size="sm" variant="flat" label={range === "all" ? L.showRecent : L.showAll} onClick={() => setRange(range === "all" ? "recent" : "all")} />
      ) : null}
    </ListGroup>
  );
}
