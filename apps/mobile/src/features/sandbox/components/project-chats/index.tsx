import { ChatsCircleIcon } from "phosphor-react-native";

import EmptyState from "@/components/ui/empty-state";
import ListSection from "@/components/ui/list-section";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import { sessionTitle } from "@/features/chats/utils/sessions";

import type { ProjectDetailState } from "../../hooks/use-project-detail";
import { formatRelativeTime } from "../../utils/format";
import { PROJECT_COPY } from "../../utils/project-content";

export type ProjectChatsProps = {
  chats: ProjectDetailState["chats"];
};

const ProjectChats = ({ chats }: ProjectChatsProps) =>
  chats.error ? (
    <Notice tone="danger" message={chats.error} actionLabel={PROJECT_COPY.retry} onAction={chats.retry} />
  ) : (
    <ListSection
      title={PROJECT_COPY.sections.chats}
      actionLabel={chats.viewAll ? PROJECT_COPY.allChats : undefined}
      onAction={chats.viewAll}
      loading={chats.loading}
      empty={
        <EmptyState
          compact
          icon={ChatsCircleIcon}
          title={PROJECT_COPY.empty.chats}
          actionLabel={PROJECT_COPY.newChat}
          onAction={chats.newChat}
        />
      }
      testID="project-chats"
    >
      {chats.items.map((session) => (
        <Row
          key={session.sessionId}
          title={sessionTitle(session)}
          subtitle={session.preview ?? undefined}
          meta={formatRelativeTime(session.lastActiveAt) ?? undefined}
          onPress={() => chats.open(session)}
        />
      ))}
    </ListSection>
  );

export default ProjectChats;
