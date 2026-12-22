import { useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import { ROUTE } from "../../../shared/routes";
import { useIncognitoRoot } from "../../app/incognito";
import { useAgentEvents } from "../../features/agents/hooks/use-agent-events";
import { ipc } from "../../lib/ipc";

const setHeld = (held: boolean) => void ipc.window.holdPreview(held).catch(() => undefined);

export function useChatPreview() {
  const { runId } = useParams();
  const navigate = useNavigate();
  useAgentEvents();
  useIncognitoRoot();

  useEffect(() => ipc.window.on("preview", (next) => void navigate(ROUTE.preview(next ?? undefined), { replace: true })), [navigate]);

  useEffect(() => {
    void ipc.app.rendererIdle().catch(() => undefined);
  }, []);

  return {
    runId,
    hold: () => setHeld(true),
    release: () => setHeld(false),
    openInMain: (id: string) => {
      setHeld(false);
      void ipc.window.openInMain(id).catch(() => undefined);
    },
  };
}
