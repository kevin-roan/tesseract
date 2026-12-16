import { ActionButton } from "../../../components/ActionButton";
import { Crossfade } from "../../../components/Presence";
import { Text } from "../../../components/Text";
import { ALL_PROJECTS_KEY } from "../../../features/agents/constants";
import type { OverviewChatsModel } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { ChatList } from "./ChatList";
import { ChatsPlaceholder } from "./ChatsPlaceholder";
import { ChatsToolbar } from "./ChatsToolbar";
import { ProjectList } from "./ProjectList";
import styles from "./Chats.module.css";

export interface ChatsSectionProps {
  model: OverviewChatsModel;
}

export function ChatsSection({ model }: ChatsSectionProps) {
  const { filters, placeholder } = model;
  const chatsView = filters.view === "chats";
  const showProject = filters.grouping !== "project" && filters.project === ALL_PROJECTS_KEY;
  return (
    <section className={styles.section} aria-label={L.title}>
      <header className={styles.header}>
        <Text as="h3" variant="label">
          {L.title}
        </Text>
        {placeholder?.kind === "loading" ? null : (
          <Text variant="caption" color="text-tertiary" tabular>
            {chatsView ? L.count(model.total) : L.projectCount(model.total)}
          </Text>
        )}
        <span className={styles.spacer} />
        <ActionButton size="sm" variant="secondary" icon="compose" label={L.newChat} onClick={model.newChat} />
      </header>
      <ChatsToolbar model={model} />
      <Crossfade id={placeholder ? placeholder.kind : filters.view} speed="fast" className={styles.body}>
        {placeholder ? (
          <ChatsPlaceholder placeholder={placeholder} onClear={model.clearFilters} onNewChat={model.newChat} />
        ) : chatsView ? (
          <ChatList groups={model.groups} showProject={showProject} model={model} />
        ) : (
          <ProjectList projects={model.projects} model={model} />
        )}
      </Crossfade>
    </section>
  );
}
