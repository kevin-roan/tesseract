import { PageBody } from "../../components/PageBody";
import { useOverviewChats } from "../../features/overview/hooks/use-overview-chats";
import { CHATS_LABELS } from "../../features/overview/labels";
import { usePageHeader } from "../../shell/header-store";
import { ChatsSection } from "../overview/chats/ChatsSection";

/** Every chat in one place: filter, group, search, archive and restore. */
export default function ChatsPage() {
  const chats = useOverviewChats();
  usePageHeader({ title: CHATS_LABELS.title });
  return (
    <PageBody label={CHATS_LABELS.title}>
      <ChatsSection model={chats} />
    </PageBody>
  );
}
