import { useCallback, useMemo, useState } from "react";
import { LIMITS, type AgentRunBrainContext } from "@tesseract/protocol";

import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";

import { BRAIN_CHIP_COPY } from "../utils/content";
import type { BrainChat } from "../utils/contexts";
import { useBrainContexts } from "./use-brain-queries";

type Pick = { id: string; title: string | null };

export type PickedContext = AgentRunBrainContext & { missing: boolean };

type ComposerBrainOptions = {
  chat: BrainChat | null;
  /** Picked from the start, for a chat opened from a context. */
  initialId: string | null;
};

const NO_USED: readonly AgentRunBrainContext[] = [];

/** The contexts that go with the next message. They belong to one computer, so a switch leaves them behind. */
export function useComposerBrain({ chat, initialId }: ComposerBrainOptions) {
  const sandboxId = useSandboxClient().sandbox?.id ?? null;
  const [picks, setPicks] = useState<{ sandboxId: string | null; items: readonly Pick[] }>(() => ({
    sandboxId,
    items: initialId ? [{ id: initialId, title: null }] : [],
  }));
  const items = useMemo(() => (picks.sandboxId === sandboxId ? picks.items : []), [picks, sandboxId]);
  const { data, isFetching } = useBrainContexts(items.length > 0);

  const picked = useMemo<PickedContext[]>(
    () =>
      items.map(({ id, title }) => {
        const context = data?.find((entry) => entry.id === id);
        return { id, title: context?.title ?? title ?? BRAIN_CHIP_COPY.unknown, missing: data !== undefined && !isFetching && !context };
      }),
    [items, data, isFetching],
  );

  const change = useCallback(
    (next: (current: readonly Pick[]) => readonly Pick[]) =>
      setPicks((current) => ({ sandboxId, items: next(current.sandboxId === sandboxId ? current.items : []) })),
    [sandboxId],
  );
  const remove = useCallback((id: string) => change((current) => current.filter((entry) => entry.id !== id)), [change]);
  const toggle = useCallback(
    ({ id, title }: AgentRunBrainContext) =>
      change((current) => {
        if (current.some((entry) => entry.id === id)) return current.filter((entry) => entry.id !== id);
        return current.length >= LIMITS.maxRunBrainContexts ? current : [...current, { id, title }];
      }),
    [change],
  );
  /** Takes back contexts whose message did not go out, even past the limit: the user decides which ones stay. */
  const restore = useCallback(
    (contexts: readonly AgentRunBrainContext[]) =>
      change((current) => [...current, ...contexts.filter(({ id }, index) => !current.some((entry) => entry.id === id) && contexts.findIndex((entry) => entry.id === id) === index)]),
    [change],
  );
  const clear = useCallback((sentIds: readonly string[]) => change((current) => current.filter(({ id }) => !sentIds.includes(id))), [change]);

  return {
    chat,
    used: chat?.used ?? NO_USED,
    picked,
    full: items.length >= LIMITS.maxRunBrainContexts,
    tooMany: items.length > LIMITS.maxRunBrainContexts,
    toggle,
    remove,
    restore,
    clear,
  };
}

export type ComposerBrainState = ReturnType<typeof useComposerBrain>;
