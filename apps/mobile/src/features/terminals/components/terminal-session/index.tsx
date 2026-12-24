import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useTerminalSession } from "@/features/sandbox/hooks/use-terminal-session";

import TerminalPage from "../terminal-page";

export type TerminalSessionProps = { id: string };

const TerminalSession = ({ id }: TerminalSessionProps) => {
  const terminal = useTerminalSession(id);
  const { client } = useSandboxClient();
  return (
    <TerminalPage
      title={terminal.title}
      subtitle={terminal.subtitle}
      badge={terminal.badge}
      actions={terminal.headerActions}
      page={terminal.session}
      stream={{ client, sessionId: id }}
      error={terminal.closeError}
      onBack={terminal.nav.back}
    />
  );
};

export default TerminalSession;
