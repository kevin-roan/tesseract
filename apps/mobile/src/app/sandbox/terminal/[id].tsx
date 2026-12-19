import { useLocalSearchParams } from "expo-router";

import { SandboxScope } from "@/features/sandbox/hooks/sandbox-scope";
import { firstParam, terminalLaunchFromParams } from "@/features/sandbox/utils/routes";
import NewTerminal from "@/features/terminals/components/new-terminal";
import TerminalSession from "@/features/terminals/components/terminal-session";

type Params = { id: string; kind?: string; projectId?: string; resume?: string; fork?: string; on?: string };

export default function TerminalScreen() {
  const params = useLocalSearchParams<Params>();
  const launch = terminalLaunchFromParams(params);
  return (
    <SandboxScope id={firstParam(params.on)}>
      {launch ? <NewTerminal launch={launch} /> : <TerminalSession id={params.id} />}
    </SandboxScope>
  );
}
