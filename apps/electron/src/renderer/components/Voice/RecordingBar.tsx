import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { IconButton } from "../IconButton";
import { Spinner } from "../Spinner";
import { Tooltip } from "../Tooltip";
import { RECORDING_BAR } from "./constants";
import { RECORDING_BAR_LABELS } from "./labels";
import { LiveWaveform } from "./LiveWaveform";
import styles from "./Voice.module.css";

export type RecordingBarPhase = "recording" | "transcribing" | "failed";

export interface RecordingBarProps {
  phase: RecordingBarPhase;
  levels: readonly number[];
  elapsedLabel: string;
  error?: string | null;
  onCancel(): void;
  /** Stops recording and transcribes into the composer, where the text can be edited before sending. */
  onFinish(): void;
  onRetry(): void;
  className?: string;
}

export function RecordingBar({ phase, levels, elapsedLabel, error, onCancel, onFinish, onRetry, className }: RecordingBarProps) {
  const recording = phase === "recording";
  const failed = phase === "failed";
  const actionLabel = failed ? RECORDING_BAR_LABELS.retry : RECORDING_BAR_LABELS.finish;
  return (
    <div className={cx(styles.bar, className)} role="group" aria-label={RECORDING_BAR_LABELS.region}>
      <div className={styles.row}>
        <IconButton
          icon="delete"
          variant="bordered"
          size={RECORDING_BAR.buttonSize}
          destructive
          label={recording ? RECORDING_BAR_LABELS.cancel : RECORDING_BAR_LABELS.discard}
          onClick={onCancel}
        />
        {recording ? <span className={styles.dot} aria-hidden /> : null}
        <LiveWaveform levels={levels} live={recording} className={styles.waveFill} />
        <span className={styles.elapsed}>{elapsedLabel}</span>
        {phase === "transcribing" ? (
          <span className={styles.action} role="progressbar" aria-label={RECORDING_BAR_LABELS.transcribing}>
            <Spinner size={RECORDING_BAR.spinnerSize} />
          </span>
        ) : (
          <Tooltip label={actionLabel} placement="top">
            <button type="button" className={styles.action} aria-label={actionLabel} onClick={failed ? onRetry : onFinish}>
              <Icon name={failed ? "rotate" : "check"} size={RECORDING_BAR.iconSize} />
            </button>
          </Tooltip>
        )}
      </div>
      {phase === "transcribing" ? <span className={styles.status}>{RECORDING_BAR_LABELS.transcribing}</span> : null}
      {failed && error ? (
        <span className={cx(styles.status, styles.error)} aria-live="polite">
          {error}
        </span>
      ) : null}
    </div>
  );
}
