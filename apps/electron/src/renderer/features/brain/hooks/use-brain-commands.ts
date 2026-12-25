import type { BrainContext } from "@tesseract/protocol";
import { useMemo, useState } from "react";
import { useNavigateTo } from "../../../app/navigation";
import { useAgentRuns } from "../../agents/hooks/use-agent-runs";
import { toPick } from "../model";
import { useBrainActions } from "./use-brain-actions";

/** What the Brain page does with a context; deleting asks first. */
export function useBrainCommands(onDeleted?: (id: string) => void) {
  const navigateTo = useNavigateTo();
  const { refresh, remove } = useBrainActions();
  const { runs } = useAgentRuns();
  const [pending, setPending] = useState<BrainContext | null>(null);
  const [asking, setAsking] = useState(false);

  return useMemo(
    () => ({
      startChat: (context: BrainContext) => navigateTo("agents", { new: true, projectId: context.projectId, brainContexts: [toPick(context)] }),
      update: (context: BrainContext) => void refresh(context),
      requestDelete: (context: BrainContext) => {
        setPending(context);
        setAsking(true);
      },
      /** Opens the chat it was written from; null once that is gone. */
      chatOpener: ({ sourceRunId, sourceSessionId }: BrainContext) => {
        const run = runs?.find(({ id }) => id === sourceRunId) ?? (sourceSessionId ? runs?.find(({ sessionId }) => sessionId === sourceSessionId) : undefined);
        return run ? () => navigateTo("agents", { runId: run.id }) : null;
      },
      deletion: {
        open: asking,
        title: pending?.title ?? "",
        close: () => setAsking(false),
        confirm: () => {
          if (pending) void remove(pending.id).then((removed) => (removed ? onDeleted?.(pending.id) : undefined));
        },
      },
    }),
    [navigateTo, refresh, remove, runs, pending, asking, onDeleted],
  );
}

export type BrainCommands = ReturnType<typeof useBrainCommands>;
