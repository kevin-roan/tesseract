import ChatComposer from "@/features/chat/components/chat-composer";
import QuestionCard from "@/features/chat/components/question-card";
import { COMPOSER_COPY } from "@/features/chat/utils/content";

import type { AgentRunScreenState } from "../../hooks/use-agent-run-screen";

export type RunFooterProps = { screen: AgentRunScreenState };

/** What the user answers with: the pending question, or the composer. */
const RunFooter = ({ screen }: RunFooterProps) => {
  const { question, composer } = screen;
  if (question) return <QuestionCard key={question.pending.id} question={question.pending} busy={question.busy} error={question.error} onAnswer={question.answer} />;
  if (!screen.showComposer) return null;
  return (
    <ChatComposer
      composer={composer}
      placeholder={screen.running ? COMPOSER_COPY.queuePlaceholder : COMPOSER_COPY.replyPlaceholder}
      queued={screen.queued}
      onStop={screen.cancel}
      testID="run-composer"
    />
  );
};

export default RunFooter;
