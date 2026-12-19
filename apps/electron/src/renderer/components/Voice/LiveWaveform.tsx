import { memo, useMemo } from "react";
import { cx } from "../../lib/cx";
import { smoothLevels } from "../../features/voice/levels";
import { WAVEFORM } from "./constants";
import styles from "./Voice.module.css";

export interface LiveWaveformProps {
  levels: readonly number[];
  /** Live bars glow in the accent color and the newest ones shine brightest; otherwise they rest muted. */
  live?: boolean;
  height?: number;
  className?: string;
}

/** Microphone levels as a soft mirrored wave of rounded bars: the newest sound is on the right and older sound fades out to the left. */
export const LiveWaveform = memo(function LiveWaveform({ levels, live = true, height = WAVEFORM.height, className }: LiveWaveformProps) {
  const smoothed = useMemo(() => smoothLevels(levels), [levels]);
  const last = Math.max(1, smoothed.length - 1);
  return (
    <div className={cx(styles.wave, live && styles.live, className)} style={{ height }} aria-hidden>
      {smoothed.map((level, index) => (
        <span key={index} className={styles.column}>
          <span
            className={styles.pillar}
            style={{ height: Math.max(WAVEFORM.minBar, level * height), opacity: 0.35 + 0.65 * (index / last) ** 1.4 }}
          />
        </span>
      ))}
    </div>
  );
});
