import { useLocalSearchParams } from "expo-router";

import Header from "@/components/ui/header";
import Menu from "@/components/ui/menu";
import Screen from "@/components/ui/screen";
import AgentRunView from "@/features/sandbox/components/agent-run-view";
import ChatComposer from "@/features/chat/components/chat-composer";
import SessionTranscript from "@/features/chats/components/session-transcript";
import ForkNotice from "@/features/chat/components/fork-notice";
import { COMPOSER_COPY, FORK_COPY } from "@/features/chat/utils/content";
import { useResumeChat } from "@/features/chats/hooks/use-resume-chat";
import { CHATS_SCREEN_COPY } from "@/features/chats/utils/content";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function ResumeChatScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const sessionId = firstParam(params.id) ?? "";
  const chat = useResumeChat(sessionId);

  if (chat.runId) return <AgentRunView runId={chat.runId} onSwitch={chat.showRun} />;

  return (
    <Screen
      scroll={false}
      header={<Header title={chat.title} subtitle={chat.project ?? CHATS_SCREEN_COPY.resumeSubtitle} onBack={chat.back}
          tone={chat.active ? "info" : undefined}
          live={chat.active}
          actions={chat.headerActions}
        />}
      footer={
        <ChatComposer
          key={chat.forking ? "fork" : "chat"}
          composer={chat.composer}
          placeholder={chat.forking ? FORK_COPY.placeholder : COMPOSER_COPY.resumePlaceholder}
          banner={chat.forking ? <ForkNotice onCancel={chat.cancelFork} /> : undefined}
          autoFocus={chat.forking}
        />
      }
    >
      {chat.cleared ? null : (
        <SessionTranscript sessionId={sessionId} active={chat.active} preview={chat.session?.preview ?? null} error={chat.error} />
      )}
      <Menu {...chat.toolsMenu} testID="chat-tools" />
    </Screen>
  );
}
