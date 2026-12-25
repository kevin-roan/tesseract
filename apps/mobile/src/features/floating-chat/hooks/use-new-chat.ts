import { useCallback, useMemo } from "react";
import type { AgentRun } from "@tesseract/protocol";

import { useChatComposer } from "@/features/chat/hooks/use-chat-composer";
import { useProjectOptions } from "@/features/chat/hooks/use-project-options";
import { useIslandStore } from "@/features/island/store/island-store";

import { useQuickRunsStore } from "../store/quick-runs-store";
import { FLOATING_CHAT_COPY } from "../utils/constants";
import { useComposerAttach } from "./use-composer-attach";

/** The composer that stays put: each message becomes a card and the input is ready for the next one. */
export function useNewChat(redacted: boolean) {
  const projectOptions = useProjectOptions();
  const add = useQuickRunsStore((state) => state.add);
  const onStarted = useCallback((run: AgentRun) => add(run.id), [add]);
  const composer = useChatComposer({ projectOptions, askForProject: false, onStarted });
  useComposerAttach(composer);

  const sharedCount = useIslandStore((state) => state.sharedItems.length);
  const takeShared = useIslandStore((state) => state.takeSharedItems);
  const { drop, project, brain } = composer;
  const attachShared = useCallback(() => drop(takeShared()), [drop, takeShared]);
  const shown = useMemo(
    () =>
      redacted
        ? {
            ...composer,
            project: project?.id ? { ...project, label: FLOATING_CHAT_COPY.hidden } : project,
            brain: { ...brain, picked: brain.picked.map((context) => ({ ...context, title: FLOATING_CHAT_COPY.hidden })) },
          }
        : composer,
    [redacted, composer, project, brain],
  );

  return { composer: shown, sharedCount, attachShared };
}
