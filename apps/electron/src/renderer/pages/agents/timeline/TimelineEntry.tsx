import type { AgentRun } from "@tesseract/protocol";
import { memo } from "react";
import { MarkdownView } from "../../../components/MarkdownView";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { ActivityGroup } from "./ActivityGroup";
import type { TimelineItem } from "./model";
import { PromptCard } from "./PromptCard";
import { RunOutcome } from "./RunOutcome";

export interface TimelineEntryProps {
  item: TimelineItem;
  /** The run the item belongs to; a session read from its transcript has none. */
  run?: AgentRun;
  now?: number;
  /** Forks the chat after a turn; left out where that is not possible. */
  onFork?: (run: AgentRun) => void;
  /** Retries a failed run. */
  onRetry?: () => void;
  retrying?: boolean;
}

function TimelineEntryView({ item, run, now, onFork, onRetry, retrying }: TimelineEntryProps) {
  switch (item.kind) {
    case "prompt":
      return <PromptCard text={item.text} startedAt={item.startedAt} attachments={item.attachments} brainContexts={run?.brainContexts} />;
    case "text":
      return <MarkdownView text={item.text} copyLabel={CONVERSATION_LABELS.copyCode} copiedLabel={CONVERSATION_LABELS.codeCopied} />;
    case "activity":
      return <ActivityGroup activity={item} now={now} />;
    case "tool":
    case "system":
      return null;
    case "outcome":
      return run ? <RunOutcome item={item} run={run} now={now} onFork={onFork} onRetry={onRetry} retrying={retrying} /> : null;
  }
}

export const TimelineEntry = memo(TimelineEntryView);
