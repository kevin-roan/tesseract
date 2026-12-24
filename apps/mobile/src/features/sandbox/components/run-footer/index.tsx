import ChatComposer from "@/features/chat/components/chat-composer";
import ForkNotice from "@/features/chat/components/fork-notice";
import QuestionCard from "@/features/chat/components/question-card";
import { COMPOSER_COPY, FORK_COPY } from "@/features/chat/utils/content";

import type { AgentRunScreenState } from "../../hooks/use-agent-run-screen";

export type RunFooterProps = { screen: AgentRunScreenState };

/** What the user answers with: the pending question, or the composer, which starts a fork while one is drafted. */
const RunFooter = ({ screen }: RunFooterProps) => {
  const { question, composer } = screen;
  if (screen.fork.source)
    return (
      <ChatComposer
        key="fork"
        composer={composer}
        placeholder={FORK_COPY.placeholder}
        banner={<ForkNotice onCancel={screen.fork.cancel} />}
        autoFocus
        testID="run-composer"
      />
    );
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
