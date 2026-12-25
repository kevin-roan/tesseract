import type { ForkLookup } from "../../features/agents/model";
import type { AgentRunChoice, Verdict } from "@tesseract/protocol";
import { useEffect, useRef } from "react";
import { ActionMenu, useActionMenu, type MenuSections } from "../../components/ActionMenu";
import { ActionButton } from "../../components/ActionButton";
import { ExpandableCard } from "../../components/ExpandableCard";
import { IconButton } from "../../components/IconButton";
import { ProgressBar } from "../../components/ProgressBar";
import { StatusBadge } from "../../components/StatusBadge";
import { Text } from "../../components/Text";
import { formatRelativeTime } from "../../features/projects/format";
import { VERDICT_STATE_ICONS, VERDICT_STATE_TONES } from "../../features/verdicts/constants";
import { VERDICT_STATE_LABELS, VERDICTS_LABELS as L } from "../../features/verdicts/labels";
import { canCancel, canEdit, canRunNow, leadChat, progressRatio, verdictProgress } from "../../features/verdicts/model";
import { VerdictActionRow } from "./VerdictActionRow";
import { VerdictChatRow } from "./VerdictChatRow";
import styles from "./VerdictsPage.module.css";

export interface VerdictCardProps {
  verdict: Verdict;
  expanded: boolean;
  focused: boolean;
  forkOf?: ForkLookup;
  onToggle(id: string): void;
  onOpenChat(runId: string): void;
  onRunNow(id: string): void;
  onCancel(id: string): void;
  onChooseAgent(verdict: Verdict, index: number, choice: AgentRunChoice): void;
  onEdit(id: string): void;
  onDelete(verdict: Verdict): void;
}

export function VerdictCard({ verdict, expanded, focused, forkOf, onToggle, onOpenChat, onRunNow, onCancel, onChooseAgent, onEdit, onDelete }: VerdictCardProps) {
  const ref = useRef<HTMLElement>(null);
  const menu = useActionMenu();
  const progress = verdictProgress(verdict.chats);
  const lead = leadChat(verdict.chats);
  const tone = VERDICT_STATE_TONES[verdict.state];
  const busy = verdict.state === "watching" || verdict.state === "acting";

  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [focused]);

  const sections: MenuSections = [
    [
      ...(canEdit(verdict) ? [{ id: "edit", label: L.edit, icon: "rename" as const, onSelect: () => onEdit(verdict.id) }] : []),
      ...(canRunNow(verdict) ? [{ id: "run", label: L.runNow, icon: "play" as const, onSelect: () => onRunNow(verdict.id) }] : []),
      ...(canCancel(verdict) ? [{ id: "cancel", label: L.cancel, icon: "stop" as const, onSelect: () => onCancel(verdict.id) }] : []),
    ],
    [{ id: "delete", label: L.delete, icon: "delete", danger: true, onSelect: () => onDelete(verdict) }],
  ];

  const meta = [
    L.progress(progress.finished, progress.total),
    progress.attention > 0 ? L.attentionCount(progress.attention) : null,
    progress.failed > 0 ? L.failedCount(progress.failed) : null,
    formatRelativeTime(verdict.completedAt ?? verdict.updatedAt),
  ].filter(Boolean);

  return (
    <ExpandableCard
      ref={ref}
      role="listitem"
      title={verdict.name}
      open={expanded}
      onToggle={() => onToggle(verdict.id)}
      highlighted={focused}
      caption={
        <>
          <Text variant="caption" color={progress.attention > 0 ? "warning" : "text-tertiary"} className={styles.meta}>
            {meta.join(" · ")}
          </Text>
          {lead && !expanded ? (
            <Text variant="caption" color="text-secondary">
              {L.chatPreview(lead.title, verdict.chats.length - 1)}
            </Text>
          ) : null}
        </>
      }
      status={<StatusBadge label={VERDICT_STATE_LABELS[verdict.state]} tone={tone} icon={VERDICT_STATE_ICONS[verdict.state]} live={busy} />}
      actions={
        <>
          {expanded && canRunNow(verdict) && verdict.state === "watching" ? (
            <ActionButton size="sm" variant="flat" icon="play" label={L.runNow} tooltip={L.runNowTooltip} onClick={() => onRunNow(verdict.id)} />
          ) : null}
          <IconButton icon="more" label={L.menu(verdict.name)} tooltip={null} size={24} onClick={(event) => menu.openBelow(event.currentTarget)} />
          <ActionMenu anchor={menu.anchor} sections={sections} onClose={menu.close} ariaLabel={verdict.name} />
        </>
      }
      footer={
        busy ? (
          <ProgressBar
            progress={verdict.state === "acting" ? null : progressRatio(progress)}
            tone={progress.attention > 0 ? "warning" : tone}
            label={L.progress(progress.finished, progress.total)}
          />
        ) : null
      }
    >
      <section className={styles.block}>
        <Text variant="overline" color="text-secondary">
          {L.chats}
        </Text>
        <div className={styles.rows}>
          {verdict.chats.map((chat) => (
            <VerdictChatRow key={chat.agentRunId} chat={chat} fork={forkOf?.({ id: chat.agentRunId, sessionId: chat.sessionId })} time={formatRelativeTime(chat.updatedAt)} onOpen={onOpenChat} />
          ))}
        </div>
      </section>

      <section className={styles.block}>
        <Text variant="overline" color="text-secondary">
          {L.actions}
        </Text>
        {verdict.actions.length === 0 ? (
          <Text variant="caption" color="text-tertiary">
            {L.noActions}
          </Text>
        ) : (
          <div className={styles.rows}>
            {verdict.actions.map((action, index) => (
              <VerdictActionRow
                key={index}
                index={index}
                action={action}
                result={verdict.actionResults[index]}
                onChooseAgent={canEdit(verdict) ? (choice) => onChooseAgent(verdict, index, choice) : undefined}
              />
            ))}
          </div>
        )}
        {verdict.actions.length > 0 && verdict.requireSuccess ? (
          <Text variant="caption" color="text-tertiary">
            {L.requireSuccess}
          </Text>
        ) : null}
      </section>
    </ExpandableCard>
  );
}
