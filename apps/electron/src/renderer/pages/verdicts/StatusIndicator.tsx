import { Spinner } from "../../components/Spinner";
import { Icon } from "../../components/Icon";
import { cssVar, TONE_COLORS, type Tone } from "../../theme/colors";
import styles from "./VerdictsPage.module.css";

export interface StatusIndicatorProps {
  tone: Tone;
  busy?: boolean;
  label?: string;
}

/** A small spinner while something runs, else a ring in the status tone. */
export function StatusIndicator({ tone, busy = false, label }: StatusIndicatorProps) {
  return (
    <span className={styles.indicator} style={{ color: cssVar(TONE_COLORS[tone].fg) }} title={label}>
      {busy ? <Spinner size={12} label={label} /> : <Icon name="status-todo" size={14} color={TONE_COLORS[tone].fg} label={label} />}
    </span>
  );
}
