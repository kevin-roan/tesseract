import { memo } from "react";
import type { ClaudeSession } from "@tesseract/protocol";

import Row from "@/components/ui/row";
import StatusDot from "@/components/ui/status-dot";
import { NEEDS_ME_COPY } from "@/features/chat/utils/content";
import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { forkText, type ForkOrigin } from "../../utils/forks";
import { sessionTitle } from "../../utils/sessions";
import ForkedFrom from "../forked-from";
import NeedsMeBadge from "../needs-me-badge";

export type SessionRowProps = {
  session: ClaudeSession;
  project: string | null;
  fork?: ForkOrigin | null;
  needsMe?: boolean;
  onOpen: (session: ClaudeSession) => void;
};

const SessionRow = ({ session, project, fork, needsMe = false, onOpen }: SessionRowProps) => {
  const title = sessionTitle(session);
  const subtitle = [session.preview, project].filter(Boolean).join("\n");
  const age = formatRelativeTime(session.lastActiveAt);
  return (
    <Row
      title={title}
      subtitle={subtitle}
      subtitleLines={2}
      note={<ForkedFrom origin={fork} />}
      meta={age}
      accessibilityLabel={[title, needsMe ? NEEDS_ME_COPY.label : null, subtitle, fork ? forkText(fork) : null, age].filter(Boolean).join(", ")}
      leading={<StatusDot tone={session.active ? "success" : "neutral"} live={session.active} />}
      trailing={needsMe ? <NeedsMeBadge /> : undefined}
      highlight={needsMe ? "success" : undefined}
      onPress={() => onOpen(session)}
      testID={`chat-${session.sessionId}`}
    />
  );
};

export default memo(SessionRow);
