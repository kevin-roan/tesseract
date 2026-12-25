import type { QueryClient } from "@tanstack/react-query";
import type { BrainContext, BrainContextDetail, ServerEventOf } from "@tesseract/protocol";

import { removeByIds, upsertById } from "@/features/sandbox/utils/collections";

import { brainKeys } from "./query-keys";

export type BrainEvent = ServerEventOf<"brain.updated" | "brain.deleted">;


/** Lists carry no text, so an open context keeps the text it has until it is read again. */
export function storeBrainContext(queryClient: QueryClient, sandboxId: string, context: BrainContext): void {
  queryClient.setQueryData<BrainContext[]>(brainKeys.list(sandboxId), (list) => (list ? upsertById(list, context) : list));
  queryClient.setQueryData<BrainContextDetail>(brainKeys.detail(sandboxId, context.id), (detail) => (detail ? { ...detail, ...context } : detail));
}

export function storeBrainDetail(queryClient: QueryClient, sandboxId: string, { content, path, ...context }: BrainContextDetail): void {
  storeBrainContext(queryClient, sandboxId, context);
  queryClient.setQueryData<BrainContextDetail>(brainKeys.detail(sandboxId, context.id), { ...context, content, path });
}

/** For a summary that just began: also drops list answers from before it, which would show the context as finished. */
export function storeStartedSummary(queryClient: QueryClient, sandboxId: string, context: BrainContext): void {
  storeBrainContext(queryClient, sandboxId, context);
  void queryClient.invalidateQueries({ queryKey: brainKeys.list(sandboxId) });
}

/** An open context is reset rather than removed, so its screen asks again and learns that it is gone. */
export function removeBrainContext(queryClient: QueryClient, sandboxId: string, contextId: string): void {
  queryClient.setQueryData<BrainContext[]>(brainKeys.list(sandboxId), (list) => (list ? removeByIds(list, [contextId]) : list));
  void queryClient.resetQueries({ queryKey: brainKeys.detail(sandboxId, contextId), exact: true });
}

export function applyBrainEvent(queryClient: QueryClient, sandboxId: string, event: BrainEvent): void {
  switch (event.type) {
    case "brain.updated":
      storeBrainContext(queryClient, sandboxId, event.context);
      void queryClient.invalidateQueries({ queryKey: brainKeys.detail(sandboxId, event.context.id), exact: true });
      return;
    case "brain.deleted":
      return removeBrainContext(queryClient, sandboxId, event.id);
  }
}
