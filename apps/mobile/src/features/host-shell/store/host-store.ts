import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { listStorage } from "@/features/sandbox/store/list-storage";

import { getHostClient } from "../api/client";
import type { PairedHost } from "../types";
import { HOST_STORE_NAME, HOST_STORE_VERSION } from "../utils/constants";
import { HOST_NO_SANDBOX } from "../utils/content";
import { useHostSessionStore } from "./host-session-store";
import { hostTokenStorage } from "./host-token-storage";

/** `workspaces[sandboxId]`: the paired sandbox entry of that host's workspace controller (projects on the host, without a sandbox). */
type PersistedHostState = { hosts: Record<string, PairedHost>; workspaces?: Record<string, string> };

type LegacyHostState = { host?: PairedHost | null };

export type HostStore = PersistedHostState & {
  tokens: Record<string, string>;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  /** Saves the host shell of `sandboxId` (the active computer by default). */
  pair: (input: { name: string; baseUrl: string; token: string }, sandboxId?: string) => Promise<PairedHost>;
  unpair: () => Promise<void>;
  forget: (sandboxId: string) => Promise<void>;
  linkWorkspace: (sandboxId: string, workspaceId: string) => void;
};

let hydration: Promise<void> | null = null;

const without = <T>(record: Record<string, T>, key: string): Record<string, T> =>
  Object.fromEntries(Object.entries(record).filter(([entry]) => entry !== key));

async function readTokens(sandboxIds: string[]): Promise<Record<string, string>> {
  const entries = await Promise.all(sandboxIds.map(async (id) => [id, await hostTokenStorage.read(id).catch(() => null)] as const));
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => Boolean(entry[1])));
}

async function adoptLegacyHost({ host }: LegacyHostState): Promise<PersistedHostState> {
  const { activeId, sandboxes } = useSandboxStore.getState();
  const owner = activeId ?? sandboxes[0]?.id ?? null;
  const token = await hostTokenStorage.readLegacy().catch(() => null);
  if (host && owner && token) await hostTokenStorage.write(owner, token);
  await hostTokenStorage.removeLegacy().catch(() => undefined);
  return { hosts: host && owner ? { [owner]: host } : {} };
}

function activeSandboxId(): string {
  const { activeId } = useSandboxStore.getState();
  if (!activeId) throw new Error(HOST_NO_SANDBOX);
  return activeId;
}

export const useHostStore = create<HostStore>()(
  persist(
    (set, get, api) => ({
      hosts: {},
      workspaces: {},
      tokens: {},
      hydrated: false,

      hydrate: () => {
        if (get().hydrated) return Promise.resolve();
        hydration ??= (async () => {
          await useSandboxStore.getState().hydrate();
          await api.persist.rehydrate();
          const tokens = await readTokens(Object.keys(get().hosts));
          const { activeId } = useSandboxStore.getState();
          const owner = selectHostOwner(get(), activeId);
          if (activeId && owner && tokens[owner]) await useHostSessionStore.getState().restore(activeId);
          set({ tokens, hydrated: true });
        })().finally(() => {
          hydration = null;
        });
        return hydration;
      },

      pair: async ({ name, baseUrl, token }, target) => {
        await get().hydrate();
        const sandboxId = target ?? activeSandboxId();
        const host: PairedHost = { name, baseUrl, addedAt: new Date().toISOString() };
        await hostTokenStorage.write(sandboxId, token);
        if (sandboxId === useSandboxStore.getState().activeId) useHostSessionStore.getState().clear();
        set((state) => ({ hosts: { ...state.hosts, [sandboxId]: host }, tokens: { ...state.tokens, [sandboxId]: token } }));
        return host;
      },

      unpair: async () => {
        const { activeId } = useSandboxStore.getState();
        useHostSessionStore.getState().clear();
        const owner = selectHostOwner(get(), activeId) ?? activeId;
        if (owner) await get().forget(owner);
      },

      forget: async (sandboxId) => {
        await get().hydrate();
        await hostTokenStorage.remove(sandboxId);
        set((state) => ({
          hosts: without(state.hosts, sandboxId),
          tokens: without(state.tokens, sandboxId),
          workspaces: without(state.workspaces ?? {}, sandboxId),
        }));
      },

      linkWorkspace: (sandboxId, workspaceId) => {
        if (get().workspaces?.[sandboxId] === workspaceId) return;
        set((state) => ({ workspaces: { ...state.workspaces, [sandboxId]: workspaceId } }));
      },
    }),
    {
      name: HOST_STORE_NAME,
      version: HOST_STORE_VERSION,
      storage: createJSONStorage(() => listStorage),
      partialize: ({ hosts, workspaces }): PersistedHostState => ({ hosts, workspaces }),
      migrate: (persisted, version) =>
        version < 2 ? adoptLegacyHost(persisted as LegacyHostState) : (persisted as PersistedHostState),
      skipHydration: true,
    },
  ),
);

/**
 * The entry the host shell of `sandboxId` is saved under: its own, else the other side of the same computer (a sandbox
 * and its host workspace share one host daemon), so direct access finds the host paired from the sandbox and back.
 */
export function selectHostOwner(state: Pick<HostStore, "hosts" | "workspaces">, sandboxId: string | null): string | null {
  if (!sandboxId) return null;
  if (state.hosts[sandboxId]) return sandboxId;
  const workspaces = state.workspaces ?? {};
  const workspace = workspaces[sandboxId];
  if (workspace && state.hosts[workspace]) return workspace;
  return Object.keys(workspaces).find((id) => workspaces[id] === sandboxId && state.hosts[id] !== undefined) ?? null;
}

export const selectHost = (state: HostStore, sandboxId: string | null): PairedHost | null => {
  const owner = selectHostOwner(state, sandboxId);
  return (owner ? state.hosts[owner] : undefined) ?? null;
};

export const selectWorkspaceId = (state: HostStore, sandboxId: string | null): string | null =>
  (sandboxId ? state.workspaces?.[sandboxId] : undefined) ?? null;

const NO_WORKSPACES: Record<string, string> = {};

export const selectWorkspaceIds = (state: HostStore): Record<string, string> => state.workspaces ?? NO_WORKSPACES;

export const selectHostToken = (state: HostStore, sandboxId: string | null): string | null => {
  const owner = selectHostOwner(state, sandboxId);
  return (owner ? state.tokens[owner] : undefined) ?? null;
};

useSandboxStore.subscribe((state, previous) => {
  if (state.activeId === previous.activeId) return;
  const { current, clear } = useHostSessionStore.getState();
  if (!current) return;
  const hosts = useHostStore.getState();
  const owner = selectHostOwner(hosts, previous.activeId);
  if (owner !== null && owner === selectHostOwner(hosts, state.activeId)) return;
  clear();
  const host = selectHost(hosts, previous.activeId);
  const token = selectHostToken(hosts, previous.activeId);
  if (host && token) getHostClient(host.baseUrl, token).lock(current.session).catch(() => undefined);
});
