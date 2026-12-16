import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import type { HostWorkspaceAccess } from "@tesseract/protocol";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { hostKeys } from "../api/query-keys";
import { selectWorkspaceId, useHostStore } from "../store/host-store";
import { workspaceEntries } from "../utils/workspace";
import { useHostClient } from "./use-host-client";

async function connectWorkspace(sandboxId: string, access: HostWorkspaceAccess): Promise<void> {
  await useSandboxStore.getState().hydrate();
  const store = useSandboxStore.getState();
  const hosts = useHostStore.getState();
  if (!store.sandboxes.some(({ id }) => id === sandboxId)) return;
  const [known, ...duplicates] = workspaceEntries(store, access, selectWorkspaceId(hosts, sandboxId));

  for (const { id } of duplicates) if (!hosts.hosts[id]) await store.removeSandbox(id);
  if (known && store.tokens[known.id] === access.token) {
    if (known.id !== sandboxId) hosts.linkWorkspace(sandboxId, known.id);
    return;
  }
  const workspace = await store.addSandbox(
    { name: known?.name ?? access.name, baseUrl: known?.baseUrl ?? access.url, token: access.token },
    { activate: false },
  );
  if (workspace.id !== sandboxId) hosts.linkWorkspace(sandboxId, workspace.id);
}

let queue: Promise<unknown> = Promise.resolve();

/** One at a time: two screens unlocking together must not add the same computer twice. */
export function syncWorkspace(sandboxId: string, access: HostWorkspaceAccess): Promise<void> {
  const next = queue.then(() => connectWorkspace(sandboxId, access));
  queue = next.catch(() => undefined);
  return next;
}

/** While the host shell is unlocked, pairs its host workspace controller (once per session) so projects can run on the host. */
export function useHostWorkspaceSync(): void {
  const { host, session, sessionClient } = useHostClient();
  const sandboxId = useSandboxStore((state) => state.activeId);
  const workspace = useQuery({
    queryKey: hostKeys.workspace(host?.baseUrl ?? "", session?.session ?? ""),
    queryFn: ({ signal }) => {
      if (!sessionClient) throw new Error("The host shell is locked.");
      return sessionClient.hostWorkspace({ signal });
    },
    enabled: sessionClient !== null,
    retry: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!workspace.data || !sandboxId) return;
    void syncWorkspace(sandboxId, workspace.data).catch(() => undefined);
  }, [workspace.data, sandboxId]);
}
