import { memo } from "react";
import type { ClaudeSession } from "@tesseract/protocol";

import Row from "@/components/ui/row";
import StatusDot from "@/components/ui/status-dot";
import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { sessionTitle } from "../../utils/sessions";

export type SessionRowProps = {
  session: ClaudeSession;
  project: string | null;
  onOpen: (session: ClaudeSession) => void;
};

const SessionRow = ({ session, project, onOpen }: SessionRowProps) => {
  return (
    <Row
      title={sessionTitle(session)}
      subtitle={[session.preview, project].filter(Boolean).join("\n")}
      subtitleLines={2}
      meta={formatRelativeTime(session.lastActiveAt)}
      leading={<StatusDot tone={session.active ? "success" : "neutral"} live={session.active} />}
      onPress={() => onOpen(session)}
      testID={`chat-${session.sessionId}`}
    />
  );
};

export default memo(SessionRow);
