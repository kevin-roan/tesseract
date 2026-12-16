import { cx } from "../../lib/cx";
import { cssVar, type SemanticColor } from "../../theme/colors";
import { isTruncated, Tooltip } from "../Tooltip";
import styles from "./KeyValueList.module.css";

export interface KeyValueRowProps {
  label: string;
  value: string;
  monospace?: boolean;
  color?: SemanticColor;
  className?: string;
  /** Blank in incognito: the label or the value names an account or project. */
  redactLabel?: boolean;
  redactValue?: boolean;
}

export function KeyValueRow({ label, value, monospace = false, color, className, redactLabel = false, redactValue = false }: KeyValueRowProps) {
  return (
    <div className={cx(styles.row, className)}>
      <span className={styles.label} data-private={redactLabel ? "" : undefined}>
        {label}
      </span>
      <Tooltip label={redactValue ? null : value} shouldShow={isTruncated}>
        <span
          className={cx(styles.value, monospace && styles.mono)}
          style={color ? { color: cssVar(color) } : undefined}
          data-private={redactValue ? "" : undefined}
        >
          {value}
        </span>
      </Tooltip>
    </div>
  );
}

/** The optional third item marks a value that names an account or project (blank in incognito). */
export type KeyValueEntry = readonly [label: string, value: string, redactValue?: boolean];

export interface KeyValueListProps {
  rows: readonly KeyValueEntry[];
  monospace?: boolean;
  flat?: boolean;
  className?: string;
  /** Every label names an account or project (blank in incognito). */
  redactLabels?: boolean;
}

export function KeyValueList({ rows, monospace = false, flat = false, className, redactLabels = false }: KeyValueListProps) {
  return (
    <div className={cx(styles.list, flat && styles.flat, className)}>
      {rows.map(([label, value, redactValue]) => (
        <KeyValueRow key={label} label={label} value={value} monospace={monospace} redactLabel={redactLabels} redactValue={redactValue} />
      ))}
    </div>
  );
}
