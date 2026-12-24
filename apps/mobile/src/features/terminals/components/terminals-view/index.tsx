import Header from "@/components/ui/header";
import Menu from "@/components/ui/menu";
import PillTabs from "@/components/ui/pill-tabs";
import ListSection from "@/components/ui/list-section";
import Screen from "@/components/ui/screen";
import MachineNotices from "@/features/machines/components/machine-notices";

import { useTerminalsScreen } from "../../hooks/use-terminals-screen";
import { TERMINALS_COPY } from "../../utils/content";
import TerminalRow from "../terminal-row";

const TerminalsView = () => {
  const screen = useTerminalsScreen();
  return (
    <Screen
      header={
        <>
          <Header title={TERMINALS_COPY.screen} onBack={screen.nav.back} actions={screen.actions} />
          <MachineNotices {...screen.problems} onPair={screen.nav.pair} onRetry={screen.retry} />
        </>
      }
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      testID="terminals-screen"
    >
      {screen.filters.length > 1 ? (
        <PillTabs options={screen.filters} value={screen.filter} onChange={screen.setFilter} testID="terminals-filter" />
      ) : null}
      <ListSection title={TERMINALS_COPY.title} loading={screen.loading} empty={TERMINALS_COPY.empty} testID="terminals-running">
        {screen.running.map((terminal) => (
          <TerminalRow
            key={terminal.id}
            terminal={terminal}
            projectName={screen.projectName(terminal.projectId)}
            closing={screen.closingId === terminal.id}
            onOpen={() => screen.nav.terminal(terminal.id)}
            onClose={() => screen.close(terminal)}
          />
        ))}
      </ListSection>
      {screen.ended.length > 0 ? (
        <ListSection title={TERMINALS_COPY.ended} testID="terminals-ended">
          {screen.ended.map((terminal) => (
            <TerminalRow
              key={terminal.id}
              terminal={terminal}
              projectName={screen.projectName(terminal.projectId)}
              onOpen={() => screen.nav.terminal(terminal.id)}
            />
          ))}
        </ListSection>
      ) : null}
      <Menu {...screen.launcher} title={TERMINALS_COPY.newTitle} testID="terminals-launch" />
    </Screen>
  );
};

export default TerminalsView;
