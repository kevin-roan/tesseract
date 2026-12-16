import { useCallback } from "react";
import { TerminalIcon } from "phosphor-react-native";
import type { TerminalInfo } from "@tesseract/protocol";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useTerminalLauncher } from "@/features/sandbox/hooks/use-terminal-launcher";
import type { TerminalLaunch } from "@/features/sandbox/types";

import { TERMINALS_COPY } from "../../utils/content";

export type NewTerminalProps = { launch: TerminalLaunch };

const NewTerminal = ({ launch }: NewTerminalProps) => {
  const nav = useSandboxNavigation();
  const onCreated = useCallback((terminal: TerminalInfo) => nav.replaceWithTerminal(terminal.id), [nav]);
  const launcher = useTerminalLauncher(launch, onCreated);

  return (
    <Screen scroll={false} header={<Header title={TERMINALS_COPY.newSession} onBack={nav.back} />}>
      {launcher.error ? (
        <EmptyState
          icon={TerminalIcon}
          title={TERMINALS_COPY.startFailed}
          message={launcher.error}
          actionLabel={TERMINALS_COPY.tryAgain}
          onAction={launcher.retry}
        />
      ) : (
        <EmptyState loading title={TERMINALS_COPY.starting} />
      )}
    </Screen>
  );
};

export default NewTerminal;
