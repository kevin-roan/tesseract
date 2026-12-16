import { memo } from "react";
import type { ClaudeSession } from "@tesseract/protocol";

import Row from "@/components/ui/row";
import StatusDot from "@/components/ui/status-dot";
import { formatTokens } from "@/features/home/utils/tokens";
import { formatRelativeTime } from "@/features/sandbox/utils/format";
import { useAppTheme } from "@/hooks/use-app-theme";
import { tintWash } from "@/theme";

import { sessionTitle } from "../../utils/sessions";

export type SessionRowProps = {
  session: ClaudeSession;
  project: string | null;
  tint?: number;
  onOpen: (session: ClaudeSession) => void;
};

const SessionRow = ({ session, project, tint, onOpen }: SessionRowProps) => {
  const { mode } = useAppTheme();
  return (
    <Row
      title={sessionTitle(session)}
      subtitle={[session.preview, [project, `${formatTokens(session.usage.totalTokens)} tokens`].filter(Boolean).join(" · ")].filter(Boolean).join("\n")}
      subtitleLines={2}
      meta={formatRelativeTime(session.lastActiveAt)}
      leading={<StatusDot tone={session.active ? "success" : "neutral"} live={session.active} />}
      wash={tintWash(tint, mode)}
      onPress={() => onOpen(session)}
      testID={`chat-${session.sessionId}`}
    />
  );
};

export default memo(SessionRow);
