import type { AgentRun } from "@tesseract/protocol";
import { memo } from "react";
import { MarkdownView } from "../../../components/MarkdownView";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { PromptCard } from "./PromptCard";
import { ReplyActions } from "./ReplyActions";
import styles from "./RunTimeline.module.css";

export interface EarlierTurnProps {
  run: AgentRun;
  onFork?: (run: AgentRun) => void;
  onOpen?: (run: AgentRun) => void;
}

function EarlierTurnView({ run, onFork, onOpen }: EarlierTurnProps) {
  const reply = run.result?.trim() || run.error;
  return (
    <div className={styles.turn}>
      <PromptCard
        text={run.prompt ?? ""}
        startedAt={run.startedAt}
        attachments={run.attachments ?? []}
        brainContexts={run.brainContexts}
        onOpen={onOpen ? () => onOpen(run) : undefined}
      />
      {reply ? (
        <MarkdownView
          text={reply}
          color={run.result?.trim() ? "text" : "danger"}
          copyLabel={CONVERSATION_LABELS.copyCode}
          copiedLabel={CONVERSATION_LABELS.codeCopied}
        />
      ) : null}
      <ReplyActions id={run.id} text={run.result} onFork={onFork && (() => onFork(run))} />
    </div>
  );
}

export const EarlierTurn = memo(EarlierTurnView);
