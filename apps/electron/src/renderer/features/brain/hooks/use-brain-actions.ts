import type { BrainContext, BrainSource } from "@tesseract/protocol";
import { useMemo } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient } from "../../../app/data";
import { showToast } from "../../../components/Toast";
import { heardCount, newestOf, useBrainActivity } from "../activity-store";
import { BRAIN_TOASTS } from "../labels";
import { hasText } from "../model";
import type { BrainWork } from "../types";
import { useBrainAnnouncer } from "./use-brain-announcer";
import { useBrainCache } from "./use-brain-cache";

export interface BrainActions {
  /** Has the agent summarize a chat into a new context. */
  saveChat(from: BrainSource): Promise<void>;
  /** Works a chat into a context; without `from`, the one it was written from. */
  refresh(context: BrainContext, from?: BrainSource): Promise<void>;
  /** Whether it is gone. */
  remove(id: string): Promise<boolean>;
}

export function useBrainActions(): BrainActions {
  const client = useApiClient();
  const cache = useBrainCache();
  const announce = useBrainAnnouncer();
  return useMemo(() => {
    const report = (error: unknown) => void showToast(BRAIN_TOASTS.failed(describeError(error)), { tone: "danger" });

    const follow = (response: BrainContext, count: number, work: BrainWork, started: string) => {
      const context = newestOf(response, count);
      useBrainActivity.getState().await(context.id, work);
      cache.upsert(context);
      if (context.state === "writing") showToast(started);
      announce(context);
    };

    return {
      saveChat: async (from) => {
        if (!client) return;
        try {
          follow(await client.createBrainContext({ from }), 0, "save", BRAIN_TOASTS.saving);
        } catch (error) {
          report(error);
        }
      },
      refresh: async (context, from) => {
        if (!client) return;
        const count = heardCount(context.id);
        try {
          const response = await client.refreshBrainContext(context.id, from ? { from } : {});
          follow(response, count, hasText(context) ? "update" : "save", BRAIN_TOASTS.updating(context.title));
        } catch (error) {
          report(error);
        }
      },
      remove: async (id) => {
        if (!client) return false;
        try {
          await client.deleteBrainContext(id);
          useBrainActivity.getState().forget(id);
          cache.remove(id);
          return true;
        } catch (error) {
          report(error);
          return false;
        }
      },
    };
  }, [client, cache, announce]);
}
