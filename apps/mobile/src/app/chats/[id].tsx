import { useLocalSearchParams } from "expo-router";

import Markdown from "@/components/markdown";
import Header from "@/components/ui/header";
import Notice from "@/components/ui/notice";
import Screen from "@/components/ui/screen";
import ChatComposer from "@/features/chat/components/chat-composer";
import { COMPOSER_COPY } from "@/features/chat/utils/content";
import { useResumeChat } from "@/features/chats/hooks/use-resume-chat";
import { CHATS_SCREEN_COPY } from "@/features/chats/utils/content";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function ResumeChatScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const chat = useResumeChat(firstParam(params.id) ?? "");

  return (
    <Screen
      header={<Header title={chat.title} subtitle={chat.project ?? CHATS_SCREEN_COPY.resumeSubtitle} onBack={chat.back} />}
      footer={<ChatComposer composer={chat.composer} placeholder={COMPOSER_COPY.resumePlaceholder} />}
    >
      {chat.error ? <Notice tone="warning" message={chat.error} /> : null}
      {chat.session?.preview ? <Markdown color="bubbleAssistantText">{chat.session.preview}</Markdown> : null}
    </Screen>
  );
}
