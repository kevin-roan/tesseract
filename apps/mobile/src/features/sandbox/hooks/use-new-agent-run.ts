import { useCallback } from "react";
import type { AgentRun } from "@tesseract/protocol";

import { useChatComposer } from "@/features/chat/hooks/use-chat-composer";
import { useProjectOptions } from "@/features/chat/hooks/use-project-options";
import { greetingTitle, PROMPT_SUGGESTIONS, type PromptSuggestion } from "@/features/chat/utils/suggestions";

import { profilePerson } from "../utils/profile";
import { useSandboxNavigation } from "./use-sandbox-navigation";
import { useSandboxIdentity } from "./use-sandbox-queries";

export function useNewAgentRun(projectId: string | null, brainContextId: string | null = null) {
  const nav = useSandboxNavigation();
  const projectOptions = useProjectOptions();
  const identity = useSandboxIdentity();
  const onStarted = useCallback((run: AgentRun) => nav.replaceWithAgentRun(run.id), [nav]);

  const composer = useChatComposer({ defaultProjectId: projectId, projectOptions, brainContextId, onStarted });
  const { setText } = composer;

  const greeting = greetingTitle(profilePerson(identity.data)?.displayName);
  const selectSuggestion = useCallback((suggestion: PromptSuggestion) => setText(suggestion.label), [setText]);

  const showSuggestions = !composer.text && composer.voice.phase === "idle" && composer.attachments.items.length === 0;

  return {
    nav,
    composer,
    projectOptions,
    greeting,
    suggestions: { visible: showSuggestions, items: PROMPT_SUGGESTIONS, select: selectSuggestion },
  };
}
