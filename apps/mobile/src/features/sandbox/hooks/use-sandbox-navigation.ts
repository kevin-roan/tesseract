import { useMemo } from "react";
import { router, type Href } from "expo-router";

import { FILE_DOWNLOAD_PARAM, FILES_ROUTE } from "@/features/files/utils/constants";

import { ADD_PROVIDER_ROUTE, PROVIDERS_ROUTE, terminalLaunchParams } from "../utils/routes";
import type { PairingPrefill, TerminalLaunch } from "../types";
import { useSandboxScopeId } from "./sandbox-scope";

export function useSandboxNavigation() {
  const scopeId = useSandboxScopeId();
  return useMemo(() => {
    const on = scopeId ? { on: scopeId } : {};
    return {
      pair: () => router.push("/pair"),
      repair: (prefill: PairingPrefill) => router.push({ pathname: "/pair", params: prefill }),
      display: () => router.push("/sandbox/display"),
      preview: (sandboxId: string, runId: string, title: string) =>
        router.push({ pathname: "/sandbox/preview", params: { sandbox: sandboxId, run: runId, title } }),
      claudeAccount: () => router.push("/sandbox/claude"),
      activity: () => router.push("/sandbox/activity"),
      appearance: () => router.push("/settings/appearance" as Href),
      voice: () => router.push("/settings/voice"),
      providers: () => router.push(PROVIDERS_ROUTE as Href),
      provider: (id: string) => router.push({ pathname: `${PROVIDERS_ROUTE}/[id]`, params: { id } } as unknown as Href),
      addProvider: () => router.push(ADD_PROVIDER_ROUTE as Href),
      replaceWithProvider: (id: string) => router.replace({ pathname: `${PROVIDERS_ROUTE}/[id]`, params: { id } } as unknown as Href),
      about: () => router.push("/settings/about"),
      files: (downloadId?: string) =>
        router.push(
          (downloadId ? { pathname: FILES_ROUTE, params: { [FILE_DOWNLOAD_PARAM]: downloadId } } : FILES_ROUTE) as Href,
        ),
      project: (id: string, processId?: string) =>
        router.push({ pathname: "/sandbox/projects/[id]", params: processId ? { id, process: processId } : { id } }),
      diff: (projectId: string) => router.push({ pathname: `/sandbox/diff/${encodeURIComponent(projectId)}`, params: { ...on } } as unknown as Href),
      projectFiles: (id: string) => router.push({ pathname: "/sandbox/files/[id]", params: { id } }),
      newProject: () => router.push("/sandbox/projects/new"),
      replaceWithProject: (id: string) => router.replace({ pathname: "/sandbox/projects/[id]", params: { id } }),
      build: (id: string) => router.push({ pathname: "/sandbox/builds/[id]", params: { id } }),
      agentRun: (id: string) => router.push({ pathname: "/sandbox/agent/[id]", params: { id, ...on } }),
      newAgentRun: (projectId?: string) =>
        router.push({ pathname: "/sandbox/agent/[id]", params: projectId ? { id: "new", projectId, ...on } : { id: "new", ...on } }),
      terminal: (id: string) => router.push({ pathname: "/sandbox/terminal/[id]", params: { id, ...on } }),
      newTerminal: (launch: TerminalLaunch) =>
        router.push({ pathname: "/sandbox/terminal/[id]", params: { ...terminalLaunchParams(launch), ...on } }),
      terminals: () => router.push("/sandbox/terminals" as Href),
      replaceWithTerminal: (id: string) => router.replace({ pathname: "/sandbox/terminal/[id]", params: { id, ...on } }),
      replaceWithAgentRun: (id: string) => router.replace({ pathname: "/sandbox/agent/[id]", params: { id, ...on } }),
      back: () => (router.canGoBack() ? router.back() : router.replace("/")),
      sandboxHub: () => router.navigate("/machine" as Href),
      hub: () => (router.canGoBack() ? router.dismissTo("/") : router.replace("/")),
    };
  }, [scopeId]);
}
