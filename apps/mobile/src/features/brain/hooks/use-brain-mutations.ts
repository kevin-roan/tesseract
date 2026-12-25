import { useCallback } from "react";
import type { BrainSource, CreateBrainContext, UpdateBrainContext } from "@tesseract/protocol";

import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useSandboxMutation } from "@/features/sandbox/hooks/use-sandbox-mutations";

import { removeBrainContext, storeBrainDetail, storeStartedSummary } from "../api/cache";
import { useBrainWatchStore } from "../store/watch-store";

export const useCreateBrainContext = () =>
  useSandboxMutation((client, body: CreateBrainContext) => client.createBrainContext(body), storeStartedSummary);

export const useUpdateBrainContext = () =>
  useSandboxMutation(
    (client, { contextId, ...body }: UpdateBrainContext & { contextId: string }) => client.updateBrainContext(contextId, body),
    storeBrainDetail,
  );

export const useRefreshBrainContext = () =>
  useSandboxMutation(
    (client, { contextId, from }: { contextId: string; from?: BrainSource }) => client.refreshBrainContext(contextId, from ? { from } : {}),
    storeStartedSummary,
  );

export const useDeleteBrainContext = () =>
  useSandboxMutation(
    (client, contextId: string) => client.deleteBrainContext(contextId),
    (queryClient, sandboxId, _context, contextId) => removeBrainContext(queryClient, sandboxId, contextId),
  );

/** Has an agent summarize a chat, into a new context or an existing one, and tells the user later how it went. */
export function useBrainSummaries() {
  const sandboxId = useSandboxClient().sandbox?.id ?? null;
  const create = useCreateBrainContext();
  const update = useRefreshBrainContext();
  const watch = useBrainWatchStore((state) => state.watch);
  const { mutateAsync: createContext } = create;
  const { mutateAsync: refreshContext } = update;

  const save = useCallback(
    async (from: BrainSource) => {
      const context = await createContext({ from });
      if (sandboxId) watch({ sandboxId, contextId: context.id, kind: "save" });
      return context;
    },
    [createContext, watch, sandboxId],
  );
  const refresh = useCallback(
    async (contextId: string, from?: BrainSource) => {
      const context = await refreshContext({ contextId, from });
      if (sandboxId) watch({ sandboxId, contextId, kind: "update" });
      return context;
    },
    [refreshContext, watch, sandboxId],
  );

  return { save, saving: create.isPending, refresh, refreshingId: update.isPending ? update.variables.contextId : null };
}
