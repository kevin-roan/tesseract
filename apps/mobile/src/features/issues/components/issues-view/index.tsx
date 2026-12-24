import Screen from "@/components/ui/screen";
import MachineHeader from "@/features/machines/components/machine-header";
import MachineNotices from "@/features/machines/components/machine-notices";

import { useIssuesTab } from "../../hooks/use-issues-tab";
import IssuesList from "../issues-list";

const IssuesView = () => {
  const { screen, problems, pair } = useIssuesTab();
  return (
    <Screen
      header={
        <>
          <MachineHeader actions={screen.headerActions} />
          <MachineNotices {...problems} onPair={pair} />
        </>
      }
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      testID="issues-tab"
    >
      <IssuesList screen={screen} />
    </Screen>
  );
};

export default IssuesView;
