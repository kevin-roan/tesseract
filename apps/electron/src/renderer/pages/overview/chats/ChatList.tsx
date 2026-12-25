import { useId } from "react";
import { KeyedList } from "../../../components/KeyedList";
import type { ChatGroup, ChatRowItem, OverviewChatsModel } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { ChatGroupHeader } from "./ChatGroupHeader";
import { ChatRow } from "./ChatRow";
import { useRowNavigation } from "./use-row-navigation";
import styles from "./Chats.module.css";

export interface ChatListProps {
  groups: readonly ChatGroup[];
  showProject: boolean;
  model: Pick<OverviewChatsModel, "openChat" | "retry" | "archive" | "unarchive">;
}

const keyOf = (item: ChatRowItem) => item.id;

export function ChatList({ groups, showProject, model }: ChatListProps) {
  const onKeyDown = useRowNavigation();
  const prefix = useId();
  return (
    <div className={styles.groups} aria-label={L.list} role="group" onKeyDown={onKeyDown}>
      {groups.map((group) => (
        <section key={group.key} className={styles.group} aria-labelledby={`${prefix}-${group.key}`}>
          <ChatGroupHeader group={group} id={`${prefix}-${group.key}`} />
          <KeyedList
            items={group.items}
            getKey={keyOf}
            label={group.label}
            className={styles.rows}
            renderItem={(item) => (
              <ChatRow item={item} showProject={showProject} onOpen={model.openChat} retry={model.retry} archive={model.archive} unarchive={model.unarchive} />
            )}
          />
        </section>
      ))}
    </div>
  );
}
