import type { AgentKind } from "@tesseract/protocol";
import { AgentLogo } from "../../components/AgentLogo";
import { ForkedFrom } from "../../components/ForkedFrom";
import { Icon } from "../../components/Icon";
import { NeedsMeBadge } from "../../components/NeedsMe";
import { ProjectLogo } from "../../components/ProjectLogo";
import { StatusBadge } from "../../components/StatusBadge";
import { Text } from "../../components/Text";
import type { ChatRowItem } from "../../features/overview/chats-types";
import { cx } from "../../lib/cx";
import { ChatStateGlyph } from "../overview/chats/ChatStateGlyph";
import { RUN_CARD } from "./constants";
import { FLOATING_CHAT_LABELS as L } from "./labels";
import styles from "./QuickRuns.module.css";

export interface QuickRunCardProps {
  chat: ChatRowItem;
  agent: AgentKind;
  provider: string | null;
  machine: string | null;
  onOpen(): void;
  onSettle(): void;
}

export function QuickRunCard({ chat, agent, provider, machine, onOpen, onSettle }: QuickRunCardProps) {
  return (
    <article className={cx(styles.card, chat.needsMe && styles.needsMe)}>
      <div className={styles.line}>
        <ProjectLogo slug={chat.project.logo} className={styles.muted} />
        <Text variant="bodySmall" color="text-secondary" redact className={styles.grow}>
          {chat.project.name}
        </Text>
        {chat.needsMe ? <NeedsMeBadge /> : null}
        {chat.attention ? <StatusBadge label={L.needsYou} tone="warning" icon="notifications" /> : <ChatStateGlyph state={chat.state} label={chat.stateLabel} />}
        <button type="button" className={styles.settle} aria-label={L.settleRun(chat.title)} onClick={onSettle}>
          <Icon name="check" size={RUN_CARD.settleIcon} />
          {L.settle}
        </button>
      </div>
      <button type="button" className={styles.open} onClick={onOpen}>
        <Text variant="label" redact className={styles.title}>
          {chat.title}
        </Text>
      </button>
      <ForkedFrom fork={chat.fork} />
      <div className={styles.line}>
        {machine ? <Icon name="host" size={RUN_CARD.machineIcon} className={styles.muted} /> : null}
        <Text variant="caption" color="text-secondary" redact className={styles.grow}>
          {machine}
        </Text>
        <Text variant="caption" color="text-tertiary" tabular>
          {chat.time}
        </Text>
        {provider ? (
          <Text variant="caption" color="text-tertiary">
            {provider}
          </Text>
        ) : null}
        <AgentLogo agent={agent} size={RUN_CARD.agentLogo} />
      </div>
    </article>
  );
}
