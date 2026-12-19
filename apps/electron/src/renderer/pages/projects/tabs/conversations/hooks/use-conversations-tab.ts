import type { ClaudeSession } from "@tesseract/protocol";
import { useCallback, useState } from "react";
import { useNavigateTo } from "../../../../../app/navigation";
import { sessionTarget } from "../model";

export function useConversationsTab(projectId: string) {
  const navigate = useNavigateTo();
  const [transcript, setTranscript] = useState<ClaudeSession | null>(null);
  const newChat = useCallback(() => navigate("agents", { new: true, projectId }), [navigate, projectId]);
  const openSession = useCallback(
    (session: ClaudeSession) => {
      const target = sessionTarget(session);
      if (target) navigate(target.page, target.params);
      else setTranscript(session);
    },
    [navigate],
  );
  const closeTranscript = useCallback(() => setTranscript(null), []);
  return { newChat, openSession, transcript, closeTranscript };
}
