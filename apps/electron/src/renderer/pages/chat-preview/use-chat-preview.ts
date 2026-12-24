import { useEffect } from "react";
import { useNavigate, useParams } from "react-router";
import { ROUTE } from "../../../shared/routes";
import { useIncognitoRoot } from "../../app/incognito";
import { useAgentEvents } from "../../features/agents/hooks/use-agent-events";
import { ipc } from "../../lib/ipc";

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
    openInMain: (id: string) => {
      void ipc.window.openInMain(id).catch(() => undefined);
    },
  };
}
