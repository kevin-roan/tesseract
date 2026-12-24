import { useState } from "react";
import { useNavigateTo } from "../../app/navigation";
import type { SidebarComposerSend } from "../../components/SidebarComposer";
import { useDraftChoice } from "../../features/agents/hooks/use-draft-choice";
import { useStartInChatWindow } from "../../features/agents/hooks/use-chat-window";
import { useDraftAttachments } from "../../features/agents/hooks/use-draft-attachments";
import { newWindowPrompt } from "../../features/agents/slash-commands";
import { useComposerProject } from "./use-composer-project";

export function useSidebarComposer() {
  const navigateTo = useNavigateTo();
  const [value, setValue] = useState("");
  const project = useComposerProject();
  const attachments = useDraftAttachments();
  const startInWindow = useStartInChatWindow();
  const agentChoice = useDraftChoice();
  const send = ({ prompt, projectId }: SidebarComposerSend) => {
    const windowPrompt = newWindowPrompt(prompt);
    if (windowPrompt !== null) {
      void startInWindow({ prompt: windowPrompt, projectId, attachmentIds: attachments.ids, ...agentChoice.start }).then((started) => {
        if (!started) return;
        setValue("");
        attachments.clear();
      });
      return;
    }
    navigateTo("agents", {
      prompt,
      send: true,
      ...(projectId ? { projectId } : {}),
      ...(attachments.ids.length > 0 ? { attachmentIds: attachments.ids } : {}),
    });
    setValue("");
    attachments.clear();
  };
  return { value, setValue, projectId: project.projectId, setProjectId: project.setProjectId, attachments, agent: agentChoice.choice?.agent ?? null, send };
}
