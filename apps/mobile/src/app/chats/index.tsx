import { useLocalSearchParams } from "expo-router";
import { ChatsIcon, PlusIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import ChatList from "@/features/chats/components/chat-list";
import { useChatsScreen } from "@/features/chats/hooks/use-chats-screen";
import { CHATS_SCREEN_COPY } from "@/features/chats/utils/content";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function ChatsScreen() {
  const params = useLocalSearchParams<{ projectId?: string }>();
  const chats = useChatsScreen(firstParam(params.projectId) ?? null);
  const empty = !chats.loading && !chats.error && chats.items.length === 0;

  return (
    <Screen
      refreshing={chats.refreshing}
      onRefresh={chats.refresh}
      header={
        <Header
          title={CHATS_SCREEN_COPY.title}
          subtitle={chats.project ?? CHATS_SCREEN_COPY.subtitle}
          onBack={chats.back}
          actions={[{ id: "new", icon: PlusIcon, label: CHATS_SCREEN_COPY.newChat, onPress: chats.newChat }]}
        />
      }
    >
      {empty ? (
        <EmptyState
          icon={ChatsIcon}
          title={CHATS_SCREEN_COPY.emptyTitle}
          message={CHATS_SCREEN_COPY.emptyMessage}
          actionLabel={CHATS_SCREEN_COPY.newChat}
          onAction={chats.newChat}
        />
      ) : (
        <ChatList
          items={chats.items}
          loading={chats.loading || !chats.hydrated}
          error={chats.error}
          onRetry={chats.retry}
          onOpen={chats.open}
          projectName={chats.projectName}
        />
      )}
    </Screen>
  );
}
