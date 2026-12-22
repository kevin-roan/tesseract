import { useCallback } from "react";

import { minimizeFloatingWindow, openMainApp } from "@/modules/tesseract-island";

import { useFloatingChatStore } from "../../store/floating-chat-store";
import { APP_LINKS } from "../constants";

export function useWindowActions() {
  const closeChat = useFloatingChatStore((state) => state.close);

  const minimize = useCallback(() => void minimizeFloatingWindow(), []);
  const expand = useCallback((runId: string | null) => void openMainApp(runId ? APP_LINKS.chat(runId) : APP_LINKS.home), []);
  const close = useCallback(() => {
    closeChat();
    void minimizeFloatingWindow();
  }, [closeChat]);

  return { minimize, expand, close };
}
