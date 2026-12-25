import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ROUTE } from "../../../shared/routes";
import { useIncognitoRoot } from "../../app/incognito";
import { useAgentEvents } from "../../features/agents/hooks/use-agent-events";
import { useQueueStore } from "../../features/agents/queue-store";
import { useAgentsUi } from "../../features/agents/store";
import { useBrainEvents } from "../../features/brain/hooks/use-brain-events";
import { useVoiceHost } from "../../features/voice";
import { ipc } from "../../lib/ipc";

/** The previewed conversation; replies move it to their newest turn. */
export function useChatPreview() {
  const { runId: opened } = useParams();
  const navigate = useNavigate();
  const selected = useAgentsUi((state) => state.selectedRunId);
  const [drafting, setDrafting] = useState(false);
  /** Queued replies are sent by the window they were written in, so it has to stay open for them. */
  const queued = useQueueStore((state) => Object.values(state.queues).some((queue) => queue.length > 0));
  const runId = opened ? (selected ?? opened) : null;
  const unsent = drafting || queued;
  useAgentEvents();
  useBrainEvents();
  useIncognitoRoot();
  useVoiceHost();

  useEffect(() => {
    if (opened) useAgentsUi.getState().select(opened);
  }, [opened]);

  useEffect(
    () =>
      ipc.window.on("preview", (next) => {
        // The route keeps the turn the preview was opened with, so reopening that one would not change it.
        if (next) useAgentsUi.getState().select(next);
        void navigate(ROUTE.preview(next ?? undefined), { replace: true });
      }),
    [navigate],
  );

  useEffect(() => {
    void ipc.window.previewState(runId, unsent).catch(() => undefined);
  }, [runId, unsent]);

  useEffect(() => {
    void ipc.app.rendererIdle().catch(() => undefined);
  }, []);

  const close = useCallback(() => void ipc.window.close().catch(() => undefined), []);
  const controls = useMemo(
    () => ({
      onExpand: (id: string) => void ipc.window.openInMain(id).catch(() => undefined),
      onClose: close,
      onUnsentChange: setDrafting,
    }),
    [close],
  );
  return { runId, close, controls };
}
