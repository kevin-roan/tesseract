import { useState } from "react";
import { useNavigateTo } from "../../app/navigation";
import type { SidebarComposerSend } from "../../components/SidebarComposer";
import { useDraftChoice } from "../../features/agents/hooks/use-draft-choice";
import { useStartInChatWindow } from "../../features/agents/hooks/use-chat-window";
import { useDraftAttachments } from "../../features/agents/hooks/use-draft-attachments";
import { newWindowPrompt } from "../../features/agents/slash-commands";
import { useBrainDraft } from "../../features/brain/hooks/use-brain-draft";
import { toPick } from "../../features/brain/model";
import { useComposerProject } from "./use-composer-project";

export function useSidebarComposer() {
  const navigateTo = useNavigateTo();
  const [value, setValue] = useState("");
  const [needsMe, setNeedsMe] = useState(false);
  const [busy, setBusy] = useState(false);
  const project = useComposerProject();
  const attachments = useDraftAttachments();
  const brain = useBrainDraft(project.projectId);
  const startInWindow = useStartInChatWindow();
  const agentChoice = useDraftChoice();
  const reset = () => {
    setValue("");
    setNeedsMe(false);
    attachments.clear();
    brain.clear();
  };
  const sendToWindow = ({ prompt, projectId }: SidebarComposerSend) => {
    if (agentChoice.locked || busy) return;
    setBusy(true);
    void startInWindow({
      prompt: attachments.prompt(prompt),
      projectId,
      attachmentIds: attachments.ids,
      brainContextIds: brain.ids,
      needsMe,
      ...agentChoice.start,
    }).then((started) => {
      setBusy(false);
      if (started) reset();
    });
  };
  const send = ({ prompt, projectId }: SidebarComposerSend) => {
    if (agentChoice.locked || busy) return;
    const windowPrompt = newWindowPrompt(prompt);
    if (windowPrompt !== null) {
      sendToWindow({ prompt: windowPrompt, projectId });
      return;
    }
    navigateTo("agents", {
      prompt: attachments.prompt(prompt),
      send: true,
      ...(projectId ? { projectId } : {}),
      ...(attachments.ids.length > 0 ? { attachmentIds: attachments.ids } : {}),
      ...(brain.hasItems ? { brainContexts: brain.picks.map(toPick) } : {}),
      ...(needsMe ? { needsMe } : {}),
      ...agentChoice.start,
    });
    reset();
  };
  return {
    value,
    setValue,
    projectId: project.projectId,
    setProjectId: project.setProjectId,
    attachments,
    brain,
    needsMe: { active: needsMe, onToggle: () => setNeedsMe((current) => !current) },
    agentChoice,
    agent: agentChoice.choice?.agent ?? null,
    busy,
    send,
    sendToWindow,
  };
}
