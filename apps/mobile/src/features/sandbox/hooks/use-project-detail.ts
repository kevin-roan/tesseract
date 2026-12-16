import { useCallback, useMemo, useState } from "react";
import type { BuildProfile, BuildTarget, ProcessInfo } from "@tesseract/protocol";

import type { HeaderAction } from "@/components/ui/header";
import type { PropertyItem } from "@/components/ui/property-list";
import { useAppRuns } from "@/features/app-runs/hooks/use-app-runs";
import { useProjectChats } from "@/features/chats/hooks/use-project-chats";
import { useProjectClaudeAccount } from "@/features/claude-account/hooks/use-project-claude-account";
import { useProjectStorage } from "@/features/storage/hooks/use-project-storage";
import { sandboxFeature } from "@/lib/features";

import { PROJECT_ACTIONS, PROJECT_PROPERTIES } from "../utils/actions";
import { newestFirst } from "../utils/collections";
import { LIST_PREVIEW_LIMIT } from "../utils/constants";
import { describeError } from "../utils/errors";
import { buildTargetOptions, frameworkLabel } from "../utils/labels";
import { PROJECT_COPY } from "../utils/project-content";
import { gitSummaryLabel, prefersDisplay, runScriptCommand, scriptCommand } from "../utils/projects";
import { HOST_RUNTIME_COPY, isHostRuntime, runtimeBadge } from "../utils/runtime";
import { isHostViewer } from "@/features/app-runs/utils/runs";
import { VIEWER_ICONS } from "@/features/app-runs/utils/content";
import { processSite, projectSites } from "../utils/sites";
import { useArtifactDownload } from "./use-artifact-download";
import { useLogStream } from "./use-log-stream";
import { useOpenSite } from "./use-open-site";
import { useProjectGitActions } from "./use-project-git-actions";
import { useProjectRename } from "./use-project-rename";
import { useConfirmedStop } from "./use-confirmed-stop";
import { useFixWithAi } from "./use-fix-with-ai";
import { useStartBuild, useStartProcess } from "./use-sandbox-mutations";
import { useSandboxNavigation } from "./use-sandbox-navigation";
import { useArtifacts, useBuilds, useListeningPorts, useProcesses, useProject, useProjectGit } from "./use-sandbox-queries";
import { useSandboxRefresh } from "./use-sandbox-refresh";
import { useScriptBookmarks } from "./use-script-bookmarks";
import { useSyncBack } from "./use-sync-back";

type LogsHost = "script" | "process" | "app";

export function useProjectDetail(projectId: string, initialProcessId: string | null) {
  const nav = useSandboxNavigation();
  const project = useProject(projectId);
  const git = useProjectGit(projectId, Boolean(project.data?.git));
  const processes = useProcesses({ projectId });
  const builds = useBuilds({ projectId });
  const artifacts = useArtifacts({ projectId });
  const ports = useListeningPorts();
  const openSite = useOpenSite();
  const startProcess = useStartProcess();
  const stopProcess = useConfirmedStop();
  const startBuild = useStartBuild();
  const downloads = useArtifactDownload();
  const sync = useSyncBack(project.data && !isHostRuntime(project.data.runtime) ? projectId : "");
  const bookmarks = useScriptBookmarks(projectId);
  const appRuns = useAppRuns(projectId);
  const chats = useProjectChats(projectId);
  const fix = useFixWithAi();
  const storage = useProjectStorage(projectId);
  const gitActions = useProjectGitActions(projectId);
  const [openLogs, setOpenLogs] = useState<{ id: string; in: LogsHost } | null>(
    initialProcessId ? { id: initialProcessId, in: "process" } : null,
  );
  const logs = useLogStream(openLogs ? { kind: "process", id: openLogs.id } : null);
  const toggleLogs = useCallback(
    (id: string, host: LogsHost) =>
      setOpenLogs((current) => (current?.id === id && current.in === host ? null : { id, in: host })),
    [],
  );
  const logsOpen = useCallback(
    (id: string | undefined, host: LogsHost) => id !== undefined && openLogs?.id === id && openLogs.in === host,
    [openLogs],
  );
  const { refreshing, refresh } = useSandboxRefresh();
  const data = project.data;
  const claudeAccount = useProjectClaudeAccount(data);
  const rename = useProjectRename();
  const openRename = rename.open;

  const runScript = useCallback(
    (script: string, display: boolean) => {
      if (!data) return;
      startProcess.mutate(
        { projectId, command: runScriptCommand(data, script), name: script, display },
        { onSuccess: (process) => setOpenLogs({ id: process.id, in: "script" }) },
      );
    },
    [data, projectId, startProcess],
  );

  const build = useCallback(
    (target: BuildTarget, profile: BuildProfile) =>
      startBuild.mutate({ projectId, target, profile }, { onSuccess: (job) => nav.build(job.id) }),
    [nav, projectId, startBuild],
  );

  const onHost = isHostRuntime(data?.runtime);
  const sandboxUi = Boolean(data) && sandboxFeature(data?.runtime);
  const emulator = sandboxUi ? appRuns.emulator : null;
  const menuHandlers = useMemo(
    () => ({
      shell: () => nav.newTerminal({ kind: "shell", projectId }),
      claudeSession: () => nav.newTerminal({ kind: "claude", projectId }),
      askClaude: () => nav.newAgentRun(projectId),
      rename: () => openRename({ id: projectId, title: data?.name ?? projectId }),
    }),
    [nav, projectId, openRename, data?.name],
  );
  const headerActions = useMemo<HeaderAction[]>(
    () => [
      ...(emulator
        ? [{ id: "emulator", icon: VIEWER_ICONS.android, label: emulator.label, onPress: emulator.open, loading: emulator.busy }]
        : []),
      { ...PROJECT_ACTIONS.askClaude, onPress: menuHandlers.askClaude },
      { ...PROJECT_ACTIONS.claudeSession, onPress: menuHandlers.claudeSession },
      { ...PROJECT_ACTIONS.shell, onPress: menuHandlers.shell },
      { ...PROJECT_ACTIONS.rename, onPress: menuHandlers.rename },
    ],
    [emulator, menuHandlers],
  );

  const showStorage = storage.show;
  const properties = useMemo<PropertyItem[]>(
    () =>
      data
        ? [
            { ...PROJECT_PROPERTIES.stack, value: [frameworkLabel(data.framework), data.packageManager].filter(Boolean).join(" · ") },
            { ...PROJECT_PROPERTIES.branch, value: gitSummaryLabel(data.git) },
            { ...PROJECT_PROPERTIES.storage, value: storage.chipLabel, onPress: showStorage },
            { ...PROJECT_PROPERTIES.files, value: PROJECT_COPY.browseFiles, onPress: () => nav.projectFiles(projectId) },
            { ...PROJECT_PROPERTIES.location, value: data.path, mono: true },
          ]
        : [],
    [data, storage.chipLabel, showStorage, nav, projectId],
  );


  const sortedProcesses = useMemo(() => newestFirst(processes.data ?? [], (process) => process.startedAt), [processes.data]);

  const scripts = useMemo(() => {
    const latest = new Map<string, ProcessInfo>();
    for (const process of sortedProcesses) if (!latest.has(process.name)) latest.set(process.name, process);
    const all = (data?.scripts ?? []).map((script) => ({
      script,
      command: scriptCommand(data?.packageManager ?? null, script),
      bookmarked: bookmarks.isBookmarked(script),
      run: latest.get(script),
    }));
    return [...all.filter((entry) => entry.bookmarked), ...all.filter((entry) => !entry.bookmarked)];
  }, [data, bookmarks, sortedProcesses]);

  const sites = useMemo(() => projectSites(ports.data?.ports, projectId), [ports.data, projectId]);

  const siteFor = useCallback((processId: string) => processSite(ports.data?.ports, processId), [ports.data]);

  const requestError = startProcess.error ?? startBuild.error ?? stopProcess.error;
  const actionError = requestError ? describeError(requestError) : fix.error;

  return {
    nav,
    project: data,
    isLoading: project.isLoading,
    error: project.error ? describeError(project.error) : null,
    retry: () => void project.refetch(),
    headerActions,
    properties,
    storage,
    git: git.data,
    scripts,
    toggleBookmark: bookmarks.toggle,
    runtimeBadge: runtimeBadge(data?.runtime),
    hostNotice: onHost && data ? HOST_RUNTIME_COPY.notice(data.path) : null,
    onHost,
    preferDisplay: data && sandboxUi ? prefersDisplay(data.framework) : false,
    offerDisplay: sandboxUi && emulator === null,
    runScript,
    runningScript: startProcess.isPending ? (startProcess.variables?.name ?? null) : null,
    targets: buildTargetOptions(data?.buildTargets ?? []),
    build,
    buildingTarget: startBuild.isPending ? (startBuild.variables?.target ?? null) : null,
    sites,
    siteFor,
    openSite: openSite.open,
    siteError: openSite.error,
    needsInstall: data?.dependenciesInstalled === false,
    processes: sortedProcesses,
    stopProcess: stopProcess.stop,
    stoppingId: stopProcess.stoppingId,
    logsOpen,
    toggleLogs,
    logs,
    builds: newestFirst(builds.data ?? [], (job) => job.createdAt, LIST_PREVIEW_LIMIT),
    artifacts: newestFirst(artifacts.data ?? [], (artifact) => artifact.createdAt),
    downloads,
    sync,
    claudeAccount,
    renameSheet: rename.sheet,
    appRuns: onHost ? { ...appRuns, entries: appRuns.entries.filter(({ viewer }) => isHostViewer(viewer)) } : appRuns,
    gitActions,
    chats,
    fixProcess: fix.fixProcess,
    fixAppRun: fix.fixAppRun,
    fixingId: fix.pendingId,
    actionError,
    refreshing,
    refresh,
  };
}

export type ProjectDetailState = ReturnType<typeof useProjectDetail>;
