import { memo } from "react";
import { cx } from "../../lib/cx";
import { dashCapacity, dashRows, dashSpan } from "../../features/voice/levels";
import { WAVEFORM } from "./constants";
import styles from "./Voice.module.css";

export interface LiveWaveformProps {
  levels: readonly number[];
  /** Live columns glide to each new level in the accent color; otherwise they rest muted. */
  live?: boolean;
  height?: number;
  className?: string;
}

/** Microphone levels as columns of short rounded dashes that grow and shrink around the midline. */
export const LiveWaveform = memo(function LiveWaveform({ levels, live = true, height = WAVEFORM.height, className }: LiveWaveformProps) {
  const capacity = dashCapacity(height, WAVEFORM.dash, WAVEFORM.gap);
  const dashes = Array.from({ length: capacity }, (_, index) => <span key={index} className={styles.dash} />);
  return (
    <div className={cx(styles.wave, live && styles.live, className)} style={{ height }} aria-hidden>
      {levels.map((level, index) => (
        <span key={index} className={styles.column}>
          <span className={styles.window} style={{ height: dashSpan(dashRows(level, capacity), WAVEFORM.dash, WAVEFORM.gap) }}>
            <span className={styles.stack}>{dashes}</span>
          </span>
        </span>
      ))}
    </div>
  );
});
