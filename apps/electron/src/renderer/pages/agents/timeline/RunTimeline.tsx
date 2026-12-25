import { canForkRun, type AgentRun, type AgentRunEvent } from "@tesseract/protocol";
import { Fragment, useMemo, type ReactNode, type Ref } from "react";
import { Timeline, type TimelineHandle } from "../../../components/Timeline";
import { cx } from "../../../lib/cx";
import { CONVERSATION_LABELS } from "../../../features/agents/labels";
import { NO_RUNS } from "./constants";
import { EarlierTurn } from "./EarlierTurn";
import { buildTimeline } from "./model";
import { ProviderSwitch } from "./ProviderSwitch";
import { earlierRuns, switchesProvider } from "./run-info";
import { TimelineEntry } from "./TimelineEntry";
import styles from "./RunTimeline.module.css";

export interface RunTimelineProps {
  run: AgentRun;
  events: readonly AgentRunEvent[];
  runs?: readonly AgentRun[];
  now?: number;
  className?: string;
  onFork?: (run: AgentRun) => void;
  onRetry?: () => void;
  retrying?: boolean;
  onOpenRun?: (runId: string) => void;
  before?: ReactNode;
  ref?: Ref<TimelineHandle>;
}

export function RunTimeline({ run, events, runs = NO_RUNS, now, className, onFork, onRetry, retrying, onOpenRun, before, ref }: RunTimelineProps) {
  const items = useMemo(() => buildTimeline(run, events), [run, events]);
  const history = useMemo(() => earlierRuns(run, runs), [run, runs]);
  const forkFor = (turn: AgentRun) => (onFork && canForkRun(turn, runs) ? onFork : undefined);
  const openTurn = onOpenRun ? (turn: AgentRun) => onOpenRun(turn.id) : undefined;
  const live = items.some((item) => item.kind === "activity" && item.endedAt === null);

  return (
    <Timeline
      ref={ref}
      resetKey={run.id}
      jumpLabel={CONVERSATION_LABELS.jump}
      className={cx(styles.timeline, className)}
      header={
        before || history.length > 0 ? (
          <div className={styles.history}>
            {before}
            {history.map((turn, index) => (
              <Fragment key={turn.id}>
                {switchesProvider(turn, history[index - 1]) ? <ProviderSwitch run={turn} /> : null}
                <EarlierTurn run={turn} onFork={forkFor(turn)} onOpen={openTurn} />
              </Fragment>
            ))}
            {switchesProvider(run, history.at(-1)) ? <ProviderSwitch run={run} /> : null}
          </div>
        ) : null
      }
    >
      {items.map((item) => (
        <TimelineEntry
          key={item.key}
          item={item}
          run={run}
          onFork={item.kind === "outcome" ? forkFor(run) : undefined}
          onRetry={item.kind === "outcome" ? onRetry : undefined}
          retrying={item.kind === "outcome" ? retrying : undefined}
          now={item.kind === "outcome" || (live && item.kind === "activity") ? now : undefined}
        />
      ))}
    </Timeline>
  );
}
