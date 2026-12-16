import Card from "@/components/ui/card";
import ListSection from "@/components/ui/list-section";
import Progress from "@/components/ui/progress";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import { SkeletonRows } from "@/components/ui/skeleton";

import ResourceHistory from "@/features/sandbox/components/resource-history";

import { useMachineTab } from "../../hooks/use-machine-tab";
import { MACHINE_TAB_COPY } from "../../utils/content";
import BuildRow from "../build-row";
import IdentitySection from "../identity-section";
import MachineHeader from "../machine-header";
import MachineNotices from "../machine-notices";
import ProcessRow from "../process-row";
import ProcessSheet from "../process-sheet";
import RunRow from "../run-row";

const MachineView = () => {
  const tab = useMachineTab();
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
      testID="machine-screen"
    >
      <ListSection title={MACHINE_TAB_COPY.resources} footnote={tab.subtitle} variant="plain" testID="machine-resources">
        {tab.loading ? (
          <SkeletonRows />
        ) : tab.gauges.length > 0 ? (
          <Card>
            {tab.gauges.map((gauge) => (
              <Progress key={gauge.id} label={gauge.label} detail={`${gauge.value} ${gauge.unit} · ${gauge.caption}`} value={gauge.fraction} />
            ))}
          </Card>
        ) : null}
      </ListSection>
      <ListSection
        title={MACHINE_TAB_COPY.processes}
        count={tab.processes.length}
        loading={tab.processesLoading}
        empty={MACHINE_TAB_COPY.noProcesses}
        testID="machine-processes"
      >
        {tab.processes.map((process) => (
          <ProcessRow
            key={process.id}
            process={process}
            projectName={tab.projectName(process.projectId)}
            stopping={tab.stoppingId === process.id}
            onOpen={() => tab.openProcess(process)}
            onStop={() => tab.stop(process.id)}
          />
        ))}
      </ListSection>
      {tab.failed.length > 0 ? (
        <ListSection title={MACHINE_TAB_COPY.failed} testID="machine-failed">
          {tab.failed.map((process) => (
            <ProcessRow
              key={process.id}
              process={process}
              projectName={tab.projectName(process.projectId)}
              onOpen={() => tab.openProcess(process)}
            />
          ))}
        </ListSection>
      ) : null}
      <ResourceHistory />
      {tab.builds.length > 0 ? (
        <ListSection title={MACHINE_TAB_COPY.builds} testID="machine-builds">
          {tab.builds.map((build) => (
            <BuildRow
              key={build.id}
              build={build}
              projectName={tab.projectName(build.projectId)}
              onPress={() => tab.nav.build(build.id)}
            />
          ))}
        </ListSection>
      ) : null}
      {tab.runs.length > 0 ? (
        <ListSection title={MACHINE_TAB_COPY.runs} testID="machine-runs">
          {tab.runs.map((run) => (
            <RunRow key={run.id} run={run} projectName={tab.projectName(run.projectId)} onPress={() => tab.nav.agentRun(run.id)} />
          ))}
        </ListSection>
      ) : null}
      <IdentitySection />
      <ListSection title={MACHINE_TAB_COPY.more} testID="machine-entries">
        {tab.entries.map(({ id, ...entry }) => (
          <Row key={id} {...entry} chevron testID={`machine-${id}`} />
        ))}
      </ListSection>
      <ProcessSheet {...tab.processSheet} />
    </Screen>
  );
};

export default MachineView;
