import { useQueryClient } from "@tanstack/react-query";
import type { BrainContext, BrainContextDetail } from "@tesseract/protocol";
import { useMemo } from "react";
import { DATA_KEYS, useApiClient } from "../../../app/data";
import { BRAIN_QUERY_KEYS } from "../constants";
import { upsertContext } from "../model";

export interface BrainCache {
  upsert(context: BrainContext): void;
  /** Also stores the text. */
  upsertDetail(detail: BrainContextDetail): void;
  setList(contexts: BrainContext[]): void;
  remove(id: string): void;
  refresh(): void;
}

export function useBrainCache(): BrainCache {
  const queryClient = useQueryClient();
  const baseUrl = useApiClient()?.baseUrl ?? "none";
  return useMemo(() => {
    const listKey = DATA_KEYS.api(baseUrl, ...BRAIN_QUERY_KEYS.list);
    const contextKey = (id: string) => DATA_KEYS.api(baseUrl, ...BRAIN_QUERY_KEYS.context(id));
    const updateList = (change: (contexts: BrainContext[]) => BrainContext[]) =>
      queryClient.setQueryData<BrainContext[]>(listKey, (current) => (current === undefined ? current : change(current)));
    return {
      upsert: (context) => {
        updateList((contexts) => upsertContext(contexts, context));
        queryClient.setQueryData<BrainContextDetail>(contextKey(context.id), (current) => (current === undefined ? current : { ...current, ...context }));
        void queryClient.invalidateQueries({ queryKey: contextKey(context.id) });
      },
      upsertDetail: (detail) => {
        const { content: _content, path: _path, ...context } = detail;
        updateList((contexts) => upsertContext(contexts, context));
        queryClient.setQueryData<BrainContextDetail>(contextKey(detail.id), detail);
      },
      setList: (contexts) => void queryClient.setQueryData(listKey, contexts),
      remove: (id) => {
        updateList((contexts) => contexts.filter((context) => context.id !== id));
        void queryClient.invalidateQueries({ queryKey: contextKey(id) });
      },
      refresh: () => {
        void queryClient.invalidateQueries({ queryKey: listKey });
        void queryClient.invalidateQueries({ queryKey: DATA_KEYS.api(baseUrl, BRAIN_QUERY_KEYS.context("")[0]) });
      },
    };
  }, [queryClient, baseUrl]);
}
