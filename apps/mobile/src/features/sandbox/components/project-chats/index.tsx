import { View } from "react-native";
import { ChatsCircleIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { ProjectDetailState } from "../../hooks/use-project-detail";
import { PROJECT_COPY } from "../../utils/project-content";
import ChatCard from "./chat-card";
import createStyles from "./styles";

export type ProjectChatsProps = {
  chats: ProjectDetailState["chats"];
  /** How many finished chats to show; running ones are always shown. Unset shows them all. */
  limit?: number;
};

const ProjectChats = ({ chats, limit }: ProjectChatsProps) => {
  const { styles } = useThemeStyles(createStyles);
  if (chats.error) {
    return <Notice tone="danger" message={chats.error} actionLabel={PROJECT_COPY.retry} onAction={chats.retry} />;
  }

  const recent = limit === undefined ? chats.recent : chats.recent.slice(0, limit);
  const truncated = recent.length < chats.recent.length;
  const empty = !chats.loading && chats.running.length === 0 && chats.recent.length === 0;
  const card = (item: (typeof chats.recent)[number]) => (
    <ChatCard key={item.id} item={item} now={chats.now} onOpen={chats.open} />
  );

  if (empty) {
    return (
      <ListSection
        title={PROJECT_COPY.sections.chats}
        actionLabel={chats.hasOlder ? PROJECT_COPY.allChats : undefined}
        onAction={chats.viewAll}
        testID="project-chats"
      >
        <EmptyState compact icon={ChatsCircleIcon} title={PROJECT_COPY.empty.chats} actionLabel={PROJECT_COPY.newChat} onAction={chats.newChat} />
      </ListSection>
    );
  }

  return (
    <View style={styles.list} testID="project-chats">
      {chats.running.length > 0 ? (
        <ListSection title={PROJECT_COPY.sections.runningChats} count={chats.running.length} variant="plain" testID="project-chats-running">
          {chats.running.map(card)}
        </ListSection>
      ) : null}
      {chats.loading || recent.length > 0 || chats.hasOlder ? (
        <ListSection
          title={PROJECT_COPY.sections.chats}
          actionLabel={truncated || chats.hasOlder ? PROJECT_COPY.allChats : undefined}
          onAction={chats.viewAll}
          loading={chats.loading}
          variant="plain"
          testID="project-chats-recent"
        >
          {recent.map(card)}
        </ListSection>
      ) : null}
    </View>
  );
};

export default ProjectChats;
