import type { AgentRun } from "@tesseract/protocol";
import { memo } from "react";
import { MarkdownView } from "../../../components/MarkdownView";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { PromptCard } from "./PromptCard";
import { ReplyCopy } from "./ReplyCopy";
import styles from "./RunTimeline.module.css";

export interface EarlierTurnProps {
  run: AgentRun;
}

/** An earlier message of the chat and Claude's final reply to it, above the turn being viewed. */
function EarlierTurnView({ run }: EarlierTurnProps) {
  const reply = run.result?.trim() || run.error;
  return (
    <div className={styles.turn}>
      <PromptCard text={run.prompt ?? ""} startedAt={run.startedAt} attachments={run.attachments ?? []} />
      {reply ? (
        <MarkdownView
          text={reply}
          color={run.result?.trim() ? "text" : "danger"}
          copyLabel={CONVERSATION_LABELS.copyCode}
          copiedLabel={CONVERSATION_LABELS.codeCopied}
        />
      ) : null}
      <ReplyCopy text={run.result} />
    </div>
  );
}

export const EarlierTurn = memo(EarlierTurnView);
