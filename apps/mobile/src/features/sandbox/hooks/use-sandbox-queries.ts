import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isApiError } from "@tesseract/client";
import type { AgentRun, AgentRunDetail, AgentRunFilter, ProjectFilter, StatusEvent } from "@tesseract/protocol";

import { fetchFileStart } from "@/features/files/services/file-content";
import { PREVIEW_MAX_BYTES, toFilePreview } from "@/features/files/utils/file-preview";
import { resolveTailnetUrl } from "@/features/tailnet";

import { fetchProviderSettings } from "../api/providers";
import { sandboxKeys } from "../api/query-keys";
import { PORTS_REFRESH_INTERVAL_MS, RECEIVED_FILES_REFRESH_INTERVAL_MS, STATUS_REFRESH_INTERVAL_MS, WINDOWS_REFRESH_INTERVAL_MS } from "../utils/constants";
import { useActiveSandbox } from "./use-sandbox-client";
import { useSandboxQuery } from "./use-sandbox-query";

export const useSandboxStatus = () =>
  useSandboxQuery(sandboxKeys.status, (client, signal) => client.status({ signal }), {
    refetchInterval: STATUS_REFRESH_INTERVAL_MS,
  });

export const useSandboxIdentity = () =>
  useSandboxQuery(sandboxKeys.identity, (client, signal) => client.identity({ signal }));

export const useSttStatus = () =>
  useSandboxQuery(sandboxKeys.stt, (client, signal) => client.stt({ signal }));

/** `null` on a computer whose controller is too old to have providers. */
export const useProviderSettings = () => useSandboxQuery(sandboxKeys.providers, fetchProviderSettings);

export const useDisplayStatus = () =>
  useSandboxQuery(sandboxKeys.display, (client, signal) => client.displayStatus({ signal }));

export const useDisplayBrowser = (enabled = true) =>
  useSandboxQuery(sandboxKeys.displayBrowser, (client, signal) => client.displayBrowser({ signal }), { enabled });

export const useDisplayWindows = (enabled = true) =>
  useSandboxQuery(sandboxKeys.displayWindows, (client, signal) => client.displayWindows({ signal }), {
    enabled,
    refetchInterval: WINDOWS_REFRESH_INTERVAL_MS,
  });

export const useProjects = () =>
  useSandboxQuery(sandboxKeys.projects, (client, signal) => client.listProjects({ signal }));

export const useProject = (projectId: string) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.project(sandboxId, projectId),
    (client, signal) => client.getProject(projectId, { signal }),
    { enabled: projectId.length > 0 },
  );

export const useProjectGit = (projectId: string, enabled = true) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.projectGit(sandboxId, projectId),
    (client, signal) => client.getProjectGit(projectId, { signal }),
    { enabled: enabled && projectId.length > 0 },
  );

export const useProjectGitDiff = (projectId: string, enabled = true) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.projectGitDiff(sandboxId, projectId),
    (client, signal) => client.getProjectGitDiff(projectId, { signal }),
    { enabled: enabled && projectId.length > 0 },
  );

export const useProjectFiles = (projectId: string, path: string) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.projectFiles(sandboxId, projectId, path),
    (client, signal) => client.listProjectFiles(projectId, path, { signal }),
    { enabled: projectId.length > 0 },
  );

export const useProjectFileContent = (projectId: string, path: string) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.projectFileContent(sandboxId, projectId, path),
    async (client, signal) => {
      const url = await resolveTailnetUrl(await client.projectFileDownloadUrl(projectId, path, { signal }));
      const { content, truncated } = await fetchFileStart(url, PREVIEW_MAX_BYTES, signal);
      return toFilePreview(content, truncated);
    },
    { enabled: projectId.length > 0 && path.length > 0, staleTime: 0 },
  );

export const useProjectStorage = (projectId: string) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.projectStorage(sandboxId, projectId),
    (client, signal) => client.projectStorage(projectId, { signal }),
    { enabled: projectId.length > 0 },
  );

export const useSyncChanges = (projectId: string) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.syncChanges(sandboxId, projectId),
    (client, signal) => client.syncChanges(projectId, { signal }),
    { enabled: projectId.length > 0 },
  );

export const useSyncRequests = (projectId: string) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.syncRequests(sandboxId, projectId),
    (client, signal) => client.syncRequests(projectId, { signal }),
    { enabled: projectId.length > 0 },
  );

export const useProcesses = (filter?: ProjectFilter) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.processes(sandboxId, filter),
    (client, signal) => client.listProcesses(filter, { signal }),
  );

export const useTerminals = () =>
  useSandboxQuery(sandboxKeys.terminals, (client, signal) => client.listTerminals({ signal }));

export const useListeningPorts = () =>
  useSandboxQuery(sandboxKeys.ports, (client, signal) => client.ports({ signal }), {
    refetchInterval: PORTS_REFRESH_INTERVAL_MS,
  });

export const useBuilds = (filter?: ProjectFilter) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.builds(sandboxId, filter),
    (client, signal) => client.listBuilds(filter, { signal }),
  );

export const useBuild = (buildId: string) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.build(sandboxId, buildId),
    (client, signal) => client.getBuild(buildId, { signal }),
    { enabled: buildId.length > 0 },
  );

export const useArtifacts = (filter?: ProjectFilter) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.artifacts(sandboxId, filter),
    (client, signal) => client.listArtifacts(filter, { signal }),
  );

export const useBuildOutputs = (enabled = true) =>
  useSandboxQuery(sandboxKeys.buildOutputs, (client, signal) => client.listBuildOutputs(undefined, { signal }), { enabled });

/** Empty on a computer whose controller is too old to list them. */
export const useComputerReceivedFiles = () =>
  useSandboxQuery(
    sandboxKeys.receivedFiles,
    (client, signal) =>
      client.listReceivedFiles({ signal }).catch((error: unknown) => {
        if (isApiError(error, "not_found")) return [];
        throw error;
      }),
    { refetchInterval: RECEIVED_FILES_REFRESH_INTERVAL_MS },
  );

export const useTaildropTargets = (enabled = true) =>
  useSandboxQuery(sandboxKeys.taildropTargets, (client, signal) => client.taildropTargets({ signal }), { enabled });

export const useAgentRuns = (filter?: AgentRunFilter) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.agentRuns(sandboxId, filter),
    (client, signal) => client.listAgentRuns(filter, { signal }),
  );

/**
 * One run with its events. Until they load it starts from the run as listed, so switching a chat's screen
 * to its next turn shows that turn right away instead of a loading screen.
 */
export function useAgentRun(runId: string) {
  const queryClient = useQueryClient();
  return useSandboxQuery(
    (sandboxId) => sandboxKeys.agentRun(sandboxId, runId),
    (client, signal) => client.getAgentRun(runId, { signal }),
    {
      enabled: runId.length > 0,
      initialData: (sandboxId): AgentRunDetail | undefined => {
        for (const [, runs] of queryClient.getQueriesData<AgentRun[]>({ queryKey: sandboxKeys.agentRunLists(sandboxId) })) {
          const listed = runs?.find((run) => run.id === runId);
          if (listed) return { ...listed, events: [] };
        }
        return undefined;
      },
    },
  );
}

/** What the run's chat changed in its project since the chat's first run, as one patch. */
export const useAgentRunChanges = (runId: string, enabled = true) =>
  useSandboxQuery(
    (sandboxId) => sandboxKeys.agentRunChanges(sandboxId, runId),
    (client, signal) => client.getAgentRunChanges(runId, { signal }),
    { enabled: enabled && runId.length > 0 },
  );

export function useSandboxActivity(): StatusEvent[] {
  const sandbox = useActiveSandbox();
  const queryClient = useQueryClient();
  const queryKey = sandbox ? sandboxKeys.activity(sandbox.id) : sandboxKeys.root;
  const { data } = useQuery({
    queryKey,
    queryFn: () => queryClient.getQueryData<StatusEvent[]>(queryKey) ?? [],
    enabled: sandbox !== null,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return data ?? [];
}

/** Folders of the computer (direct access only); an empty path is the home. */
export const useHostFolders = (path: string) =>
  useSandboxQuery(
    (id) => sandboxKeys.hostFolders(id, path),
    (client, signal) => client.hostFolders(path || undefined, { signal }),
  );
