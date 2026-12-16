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
  run: AgentRun;
  now?: number;
}

function TimelineEntryView({ item, run, now }: TimelineEntryProps) {
  switch (item.kind) {
    case "prompt":
      return <PromptCard text={item.text} startedAt={item.startedAt} attachments={item.attachments} />;
    case "text":
      return <MarkdownView text={item.text} copyLabel={CONVERSATION_LABELS.copyCode} copiedLabel={CONVERSATION_LABELS.codeCopied} />;
    case "activity":
      return <ActivityGroup activity={item} now={now} />;
    case "tool":
    case "system":
      return null;
    case "outcome":
      return <RunOutcome item={item} run={run} now={now} />;
  }
}

export const TimelineEntry = memo(TimelineEntryView);
