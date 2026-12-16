import { useCallback, useMemo, useState } from "react";
import type { ListeningPort, ProcessInfo } from "@tesseract/protocol";

import type { HeaderAction } from "@/components/ui/header";
import { useMachineSides } from "@/features/machines/hooks/use-machine-sides";

import { PROJECTS_HEADER_ACTIONS } from "../utils/actions";
import { describeError } from "../utils/errors";
import { activeWork, activeWorkCount, projectCardModels } from "../utils/overview";
import { HOST_RUNTIME_COPY, projectsEmptyLabel } from "../utils/runtime";
import { filterProjects, projectFilters, PROJECTS_TAB_COPY, withActivity, type ProjectsFilter } from "../utils/projects-tab";
import { sortSites } from "../utils/sites";
import { useConfirmedStop } from "./use-confirmed-stop";
import { useSandboxClient } from "./use-sandbox-client";
import { useSandboxLink } from "./use-sandbox-events";
import { useOpenSite } from "./use-open-site";
import { useProjectMenu } from "./use-project-menu";
import { useProjectLabel } from "./use-project-names";
import { useSandboxNavigation } from "./use-sandbox-navigation";
import { useSandboxProblems } from "./use-sandbox-problems";
import { useAgentRuns, useBuilds, useListeningPorts, useProcesses, useProjects } from "./use-sandbox-queries";
import { useSandboxRefresh } from "./use-sandbox-refresh";
import { useSandboxRuntime } from "./use-sandbox-runtime";

export function useProjectsScreen() {
  const nav = useSandboxNavigation();
  const { sandbox, hydrated } = useSandboxClient();
  const link = useSandboxLink();
  const projects = useProjects();
  const processes = useProcesses();
  const builds = useBuilds();
  const runs = useAgentRuns();
  const projectName = useProjectLabel();
  const ports = useListeningPorts();
  const openSite = useOpenSite();
  const stopProcess = useConfirmedStop();
  const projectMenu = useProjectMenu();
  const problems = useSandboxProblems(projects.error);
  const { refreshing, refresh } = useSandboxRefresh();
  const { onHost, badge: runtimeBadge } = useSandboxRuntime();
  const sides = useMachineSides();

  const running = useMemo(
    () => activeWork({ processes: processes.data, builds: builds.data, runs: runs.data }),
    [processes.data, builds.data, runs.data],
  );

  const cards = useMemo(
    () => withActivity(projectCardModels(sides.projects, running, { builds: builds.data, runs: runs.data }), running),
    [sides.projects, running, builds.data, runs.data],
  );

  const sites = useMemo(() => sortSites(ports.data?.ports), [ports.data]);
  const [selected, setFilter] = useState<ProjectsFilter>("all");
  const filter: ProjectsFilter = selected === "sites" && sites.length === 0 ? "all" : selected;
  const filters = useMemo(() => projectFilters(cards, sites.length), [cards, sites.length]);

  const sitePress = useCallback(
    (site: ListeningPort) => {
      const { projectId, processId } = site;
      return projectId ? () => nav.project(projectId, processId ?? undefined) : undefined;
    },
    [nav],
  );

  const headerActions = useMemo<HeaderAction[]>(
    () => [
      { ...PROJECTS_HEADER_ACTIONS.add, onPress: nav.newProject },
      { ...PROJECTS_HEADER_ACTIONS.files, onPress: () => nav.files() },
    ],
    [nav],
  );

  const processPress = useCallback(
    (process: ProcessInfo) => {
      const { projectId } = process;
      return projectId ? () => nav.project(projectId, process.id) : undefined;
    },
    [nav],
  );

  return {
    nav,
    hydrated,
    sandbox,
    link,
    headerActions,
    runtimeBadge,
    missingToken: problems.missingToken,
    issue: problems.issue,
    repair: problems.repair,
    projectsError: problems.error,
    retryProjects: () => void projects.refetch(),
    projects: filterProjects(cards, filter),
    projectsLoading: projects.isLoading,
    addProject: nav.newProject,
    emptyTitle: PROJECTS_TAB_COPY.empty[filter],
    emptyLabel: filter === "all" ? projectsEmptyLabel(onHost) : undefined,
    emptyActionLabel: onHost ? HOST_RUNTIME_COPY.openFolder : PROJECTS_TAB_COPY.add,
    openProject: (id: string) => {
      sides.prepare(id);
      nav.project(id);
    },
    askClaude: (id: string) => {
      sides.prepare(id);
      nav.newAgentRun(id);
    },
    projectMenu: (project: Parameters<typeof projectMenu.open>[0]) => {
      sides.prepare(project.id);
      projectMenu.open(project);
    },
    projectMenuSheet: projectMenu.menu,
    renameSheet: projectMenu.renameSheet,
    removeError: projectMenu.removeError,
    running,
    runningCount: activeWorkCount(running),
    processPress,
    projectName,
    filter,
    filters,
    setFilter,
    problems,
    sites,
    sitePress,
    openSite: openSite.open,
    siteError: openSite.error,
    stopProcess: stopProcess.stop,
    stoppingId: stopProcess.stoppingId,
    stopError: stopProcess.error ? describeError(stopProcess.error) : null,
    refreshing,
    refresh,
  };
}
