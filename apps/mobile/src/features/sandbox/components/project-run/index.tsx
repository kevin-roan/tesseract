import LogView from "@/components/log-view";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import AppRunsSection from "@/features/app-runs/components/app-runs-section";

import type { ProjectDetailState } from "../../hooks/use-project-detail";
import { PROJECT_COPY } from "../../utils/project-content";
import ProcessCard from "../process-card";
import ScriptCard from "../script-card";

export type ProjectRunProps = {
  detail: ProjectDetailState;
};

const ProjectRun = ({ detail }: ProjectRunProps) => {
  const logs = <LogView lines={detail.logs.lines} emptyLabel={detail.logs.error ?? PROJECT_COPY.waitingForOutput} inline />;

  return (
    <>
      <AppRunsSection
        runs={detail.appRuns}
        logsOpen={(id) => detail.logsOpen(id, "app")}
        onToggleLogs={(id) => detail.toggleLogs(id, "app")}
        logs={logs}
        onFix={(run, label) => void detail.fixAppRun(run, label)}
        fixingId={detail.fixingId}
      />
      {detail.needsInstall ? <Notice message={PROJECT_COPY.needsInstall} /> : null}
      <ListSection title={PROJECT_COPY.sections.scripts} variant="plain" empty={PROJECT_COPY.empty.scripts}>
        {detail.scripts.map(({ script, command, bookmarked, run }) => (
          <ScriptCard
            key={script}
            script={script}
            command={command}
            preferDisplay={detail.preferDisplay}
            offerDisplay={detail.offerDisplay}
            onRun={(display) => detail.runScript(script, display)}
            onShowDisplay={detail.onHost ? undefined : detail.nav.display}
            running={detail.runningScript === script}
            bookmarked={bookmarked}
            onToggleBookmark={() => detail.toggleBookmark(script)}
            run={run}
            logsOpen={detail.logsOpen(run?.id, "script")}
            onToggleLogs={run ? () => detail.toggleLogs(run.id, "script") : undefined}
            logs={logs}
            onStop={run ? () => detail.stopProcess(run.id) : undefined}
            stopping={run !== undefined && detail.stoppingId === run.id}
            onFix={run ? () => void detail.fixProcess(run) : undefined}
            fixing={run !== undefined && detail.fixingId === run.id}
          />
        ))}
      </ListSection>
      <ListSection title={PROJECT_COPY.sections.processes} variant="plain" empty={PROJECT_COPY.empty.processes}>
        {detail.processes.map((process) => (
          <ProcessCard
            key={process.id}
            process={process}
            onStop={() => detail.stopProcess(process.id)}
            stopping={detail.stoppingId === process.id}
            onToggleLogs={() => detail.toggleLogs(process.id, "process")}
            logsOpen={detail.logsOpen(process.id, "process")}
            logs={logs}
            site={detail.siteFor(process.id)}
            onOpenSite={detail.openSite}
            onFix={() => void detail.fixProcess(process)}
            fixing={detail.fixingId === process.id}
          />
        ))}
      </ListSection>
    </>
  );
};

export default ProjectRun;
