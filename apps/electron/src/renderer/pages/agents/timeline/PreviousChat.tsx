import type { AgentRun } from "@tesseract/protocol";
import { memo, useMemo, useState } from "react";
import { ExpandableCard } from "../../../components/ExpandableCard";
import { IconButton } from "../../../components/IconButton";
import { Text } from "../../../components/Text";
import { joinMeta } from "../../../features/agents/format";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { EarlierTurn } from "./EarlierTurn";
import { chatTitle, formatClock } from "./run-info";
import { TimelineEntry } from "./TimelineEntry";
import { usePreviousChat } from "./use-previous-chat";
import styles from "./RunTimeline.module.css";

export interface PreviousChatProps {
  runId: string;
  runs?: readonly AgentRun[];
  claudeTitles?: boolean;
  onOpen?: (runId: string) => void;
  seenIds?: ReadonlySet<string>;
}

function PreviousChatView({ runId, runs, claudeTitles = false, onOpen, seenIds }: PreviousChatProps) {
  const [open, setOpen] = useState(false);
  const model = usePreviousChat(runId, runs, open);
  const visited = useMemo(() => {
    const next = new Set(seenIds);
    next.add(runId);
    return next;
  }, [seenIds, runId]);
  const title = model.previousRun ? chatTitle(model.previousRun, claudeTitles) : CONVERSATION_LABELS.previousChat;
  const caption = model.previousRun
    ? joinMeta(CONVERSATION_LABELS.previousChat, formatClock(model.previousRun.startedAt))
    : undefined;
  const nestedId = model.nestedPreviousChatId && !visited.has(model.nestedPreviousChatId) ? model.nestedPreviousChatId : null;

  return (
    <ExpandableCard
      title={title}
      caption={
        caption ? (
          <Text variant="caption" color="text-tertiary">
            {caption}
          </Text>
        ) : undefined
      }
      open={open}
      onToggle={() => setOpen((current) => !current)}
      actions={
        onOpen ? (
          <IconButton icon="back" label={CONVERSATION_LABELS.openPreviousChat} onClick={() => onOpen(runId)} />
        ) : undefined
      }
    >
      <div className={styles.previousChatBody}>
        {model.loading ? (
          <Text variant="caption" color="text-tertiary">
            {CONVERSATION_LABELS.previousChatLoading}
          </Text>
        ) : model.error ? (
          <div className={styles.previousChatError}>
            <Text variant="caption" color="danger">
              {CONVERSATION_LABELS.previousChatLoadFailed}
            </Text>
            <button type="button" className={styles.textAction} onClick={model.retry}>
              {CONVERSATION_LABELS.retry}
            </button>
          </div>
        ) : (
          <>
            {nestedId ? (
              <PreviousChat
                runId={nestedId}
                runs={model.runs}
                claudeTitles={claudeTitles}
                onOpen={onOpen}
                seenIds={visited}
              />
            ) : null}
            {model.history.map((turn) => (
              <EarlierTurn
                key={turn.id}
                run={turn}
                onOpen={onOpen ? (target) => onOpen(target.id) : undefined}
              />
            ))}
            {model.items.map((item) => (
              <TimelineEntry key={item.key} item={item} run={model.previousRun ?? undefined} />
            ))}
          </>
        )}
      </div>
    </ExpandableCard>
  );
}

export const PreviousChat = memo(PreviousChatView);
