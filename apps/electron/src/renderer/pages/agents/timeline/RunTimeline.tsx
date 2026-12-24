import { canForkRun, type AgentRun, type AgentRunEvent } from "@tesseract/protocol";
import { useMemo, type Ref } from "react";
import { Timeline, type TimelineHandle } from "../../../components/Timeline";
import { cx } from "../../../lib/cx";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { NO_RUNS } from "./constants";
import { EarlierTurn } from "./EarlierTurn";
import { buildTimeline } from "./model";
import { earlierRuns } from "./run-info";
import { TimelineEntry } from "./TimelineEntry";
import styles from "./RunTimeline.module.css";

export interface RunTimelineProps {
  run: AgentRun;
  events: readonly AgentRunEvent[];
  runs?: readonly AgentRun[];
  now?: number;
  className?: string;
  /** Offers to fork the chat after each turn that allows it. */
  onFork?: (run: AgentRun) => void;
  ref?: Ref<TimelineHandle>;
}

/** A chat as one column: earlier turns, the prompt being viewed, then Claude's replies and the work between them. */
export function RunTimeline({ run, events, runs = NO_RUNS, now, className, onFork, ref }: RunTimelineProps) {
  const items = useMemo(() => buildTimeline(run, events), [run, events]);
  const history = useMemo(() => earlierRuns(run, runs), [run, runs]);
  const forkFor = (turn: AgentRun) => (onFork && canForkRun(turn, runs) ? onFork : undefined);
  const live = items.some((item) => item.kind === "activity" && item.endedAt === null);

  return (
    <Timeline
      ref={ref}
      resetKey={run.id}
      jumpLabel={CONVERSATION_LABELS.jump}
      className={cx(styles.timeline, className)}
      header={
        history.length > 0 ? (
          <div className={styles.history}>
            {history.map((turn) => (
              <EarlierTurn key={turn.id} run={turn} onFork={forkFor(turn)} />
            ))}
          </div>
        ) : null
      }
    >
      {items.map((item) => (
        <TimelineEntry key={item.key} item={item} run={run} onFork={item.kind === "outcome" ? forkFor(run) : undefined} now={item.kind === "outcome" || (live && item.kind === "activity") ? now : undefined} />
      ))}
    </Timeline>
  );
}
