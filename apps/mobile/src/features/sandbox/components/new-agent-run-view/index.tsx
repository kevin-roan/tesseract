import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import EmptyState from "@/components/ui/empty-state";
import ChatComposer from "@/features/chat/components/chat-composer";
import PromptSuggestions from "@/features/chat/components/prompt-suggestions";
import { COMPOSER_COPY, NEW_CHAT_COPY } from "@/features/chat/utils/content";

import { useNewAgentRun } from "../../hooks/use-new-agent-run";

export type NewAgentRunViewProps = {
  projectId: string | null;
  /** A brain context the chat starts from. */
  brainContextId?: string | null;
};

const NewAgentRunView = ({ projectId, brainContextId }: NewAgentRunViewProps) => {
  const { nav, composer, greeting, suggestions } = useNewAgentRun(projectId, brainContextId);

  return (
    <Screen
      scroll={false}
      header={<Header title={NEW_CHAT_COPY.title} onBack={nav.back} />}
      footer={
        <>
          {suggestions.visible ? <PromptSuggestions suggestions={suggestions.items} onSelect={suggestions.select} /> : null}
          <ChatComposer composer={composer} placeholder={COMPOSER_COPY.chatPlaceholder} testID="new-run-composer" />
        </>
      }
    >
      <EmptyState title={greeting} message={NEW_CHAT_COPY.subtitle} />
    </Screen>
  );
};

export default NewAgentRunView;
