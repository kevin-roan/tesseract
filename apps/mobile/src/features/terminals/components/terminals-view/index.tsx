import Menu from "@/components/ui/menu";
import PillTabs from "@/components/ui/pill-tabs";
import ListSection from "@/components/ui/list-section";
import Screen from "@/components/ui/screen";
import MachineHeader from "@/features/machines/components/machine-header";
import MachineNotices from "@/features/machines/components/machine-notices";

import { useTerminalsTab } from "../../hooks/use-terminals-tab";
import { TERMINALS_COPY } from "../../utils/content";
import TerminalRow from "../terminal-row";

const TerminalsView = () => {
  const tab = useTerminalsTab();
  return (
    <Screen
      header={
        <>
          <MachineHeader actions={tab.actions} />
          <MachineNotices {...tab.problems} onPair={tab.nav.pair} onRetry={tab.retry} />
        </>
      }
      refreshing={tab.refreshing}
      onRefresh={tab.refresh}
      testID="terminals-screen"
    >
      {tab.filters.length > 1 ? (
        <PillTabs options={tab.filters} value={tab.filter} onChange={tab.setFilter} testID="terminals-filter" />
      ) : null}
      <ListSection title={TERMINALS_COPY.title} loading={tab.loading} empty={TERMINALS_COPY.empty} testID="terminals-running">
        {tab.running.map((terminal) => (
          <TerminalRow
            key={terminal.id}
            terminal={terminal}
            projectName={tab.projectName(terminal.projectId)}
            closing={tab.closingId === terminal.id}
            onOpen={() => tab.nav.terminal(terminal.id)}
            onClose={() => tab.close(terminal)}
          />
        ))}
      </ListSection>
      {tab.ended.length > 0 ? (
        <ListSection title={TERMINALS_COPY.ended} testID="terminals-ended">
          {tab.ended.map((terminal) => (
            <TerminalRow
              key={terminal.id}
              terminal={terminal}
              projectName={tab.projectName(terminal.projectId)}
              onOpen={() => tab.nav.terminal(terminal.id)}
            />
          ))}
        </ListSection>
      ) : null}
      <Menu {...tab.launcher} title={TERMINALS_COPY.newTitle} testID="terminals-launch" />
    </Screen>
  );
};

export default TerminalsView;
