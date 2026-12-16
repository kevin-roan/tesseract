import { CubeIcon, HammerIcon, SparkleIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import PillTabs from "@/components/ui/pill-tabs";
import Row from "@/components/ui/row";
import Screen from "@/components/ui/screen";
import { SkeletonRows } from "@/components/ui/skeleton";
import MachineHeader from "@/features/machines/components/machine-header";
import MachineNotices from "@/features/machines/components/machine-notices";

import { useProjectsScreen } from "../../hooks/use-projects-screen";
import { buildSubtitle } from "../../utils/describe";
import { buildTargetLabel } from "../../utils/labels";
import { PROJECTS_TAB_COPY } from "../../utils/projects-tab";
import OptionMenu from "../option-menu";
import ProcessCard from "../process-card";
import ProjectCard from "../project-card";
import RenameProjectSheet from "../rename-project-sheet";
import WebLinkCard from "../web-link-card";

const ProjectsView = () => {
  const tab = useProjectsScreen();

  return (
    <Screen
      header={
        <>
          <MachineHeader actions={tab.headerActions} />
          <MachineNotices {...tab.problems} onPair={tab.nav.pair} onRetry={tab.retryProjects} />
        </>
      }
      refreshing={tab.refreshing}
      onRefresh={tab.refresh}
      testID="projects-screen"
    >
      <PillTabs options={tab.filters} value={tab.filter} onChange={tab.setFilter} testID="projects-filter" />
      {tab.removeError ? <Notice tone="danger" message={tab.removeError} /> : null}
      {tab.stopError ? <Notice tone="danger" message={tab.stopError} /> : null}
      {tab.siteError ? <Notice tone="danger" message={tab.siteError} /> : null}

      {tab.filter === "active" && tab.running.runs.length + tab.running.builds.length > 0 ? (
        <ListSection title={PROJECTS_TAB_COPY.running} count={tab.running.runs.length + tab.running.builds.length} testID="running-section">
          {tab.running.runs.map((run) => (
            <Row
              key={run.id}
              icon={SparkleIcon}
              title={run.prompt}
              subtitle={tab.projectName(run.projectId) ?? undefined}
              chevron
              onPress={() => tab.nav.agentRun(run.id)}
            />
          ))}
          {tab.running.builds.map((build) => (
            <Row
              key={build.id}
              icon={HammerIcon}
              title={buildTargetLabel(build.target)}
              subtitle={buildSubtitle(build, tab.projectName(build.projectId))}
              chevron
              onPress={() => tab.nav.build(build.id)}
            />
          ))}
        </ListSection>
      ) : null}

      {tab.filter === "active" && tab.running.processes.length > 0 ? (
        <ListSection title={PROJECTS_TAB_COPY.processes} count={tab.running.processes.length} variant="plain" testID="running-processes">
          {tab.running.processes.map((process) => (
            <ProcessCard
              key={process.id}
              process={process}
              onPress={tab.processPress(process)}
              onStop={() => tab.stopProcess(process.id)}
              stopping={tab.stoppingId === process.id}
            />
          ))}
        </ListSection>
      ) : null}

      {tab.projectsLoading ? (
        <SkeletonRows count={4} />
      ) : tab.filter === "sites" ? (
        <ListSection variant="plain" testID="sites-list">
          {tab.sites.map((site) => (
            <WebLinkCard key={site.port} site={site} onOpen={tab.openSite} onPress={tab.sitePress(site)} />
          ))}
        </ListSection>
      ) : (
        <ListSection
          variant="plain"
          empty={
            <EmptyState
              compact
              icon={CubeIcon}
              title={tab.emptyTitle}
              message={tab.emptyLabel}
              actionLabel={PROJECTS_TAB_COPY.add}
              onAction={tab.addProject}
            />
          }
          testID="projects-list"
        >
          {tab.projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onPress={() => tab.openProject(project.id)}
              onChat={() => tab.askClaude(project.id)}
              onMore={() => tab.projectMenu({ id: project.id, title: project.title })}
            />
          ))}
        </ListSection>
      )}

      <OptionMenu testID="project-menu" {...tab.projectMenuSheet} />
      <RenameProjectSheet state={tab.renameSheet} />
    </Screen>
  );
};

export default ProjectsView;
