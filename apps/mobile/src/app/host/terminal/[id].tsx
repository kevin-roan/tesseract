import { useLocalSearchParams } from "expo-router";

import { useHostTerminalSession } from "@/features/host-shell/hooks/use-host-terminal-session";
import TerminalPage from "@/features/terminals/components/terminal-page";

export default function HostTerminalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const terminal = useHostTerminalSession(id);
  return (
    <TerminalPage
      title={terminal.title}
      subtitle={terminal.subtitle}
      badge={terminal.badge}
      actions={terminal.headerActions}
      page={terminal.page}
      stream={{ client: terminal.client, sessionId: id }}
      error={terminal.closeError}
      onBack={terminal.nav.back}
    />
  );
}
