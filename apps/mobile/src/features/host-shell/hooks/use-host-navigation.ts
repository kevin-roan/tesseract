import { useMemo } from "react";
import { router, type Href } from "expo-router";

import type { HostDeviceKind, HostScreenTarget } from "../types";
import { HOST_DESKTOP_NEXT, HOST_DEVICES } from "../utils/devices";

function showScreen(navigate: typeof router.push, { kind, serial }: HostScreenTarget) {
  const spec = HOST_DEVICES[kind];
  if (!spec) return;
  if (serial) navigate({ pathname: spec.route, params: { serial } });
  else navigate(spec.route);
}

export function useHostNavigation() {
  return useMemo(
    () => ({
      open: () => router.push("/host"),
      projectChat: (projectId: string, workspaceId: string) =>
        router.push({ pathname: "/sandbox/agent/[id]", params: { id: "new", projectId, on: workspaceId } }),
      projectShell: (projectId: string, workspaceId: string) =>
        router.push({ pathname: "/sandbox/terminal/[id]", params: { id: "new", kind: "shell", projectId, on: workspaceId } }),
      terminal: (id: string) => router.push({ pathname: "/host/terminal/[id]", params: { id } }),
      run: () => router.push("/host/run" as Href),
      display: () => router.push("/host/display" as Href),
      screen: (target: HostScreenTarget) => showScreen(router.push, target),
      stream: (kind?: HostDeviceKind) =>
        kind === "ios" ? router.push({ pathname: "/host/stream", params: { kind } }) : router.push("/host/stream"),
      replaceWithScreen: (target: HostScreenTarget) => showScreen(router.replace, target),
      pairForScreen: ({ kind, serial }: HostScreenTarget) =>
        router.replace({ pathname: "/host", params: serial ? { next: kind, serial } : { next: kind } }),
      desktop: () => router.push("/host/desktop" as Href),
      replaceWithDesktop: () => router.replace("/host/desktop" as Href),
      desktopView: (source: string, viewOnly: boolean) =>
        router.push({ pathname: "/host/desktop/view", params: viewOnly ? { source, view: "1" } : { source } } as unknown as Href),
      pairForDesktop: () => router.replace({ pathname: "/host", params: { next: HOST_DESKTOP_NEXT } }),
      back: () => (router.canGoBack() ? router.back() : router.replace("/machine" as Href)),
      pairScreen: () => (router.canGoBack() ? router.back() : router.replace("/host")),
    }),
    [],
  );
}
