import { memo } from "react";
import type { SplitCell, SplitRow } from "../../features/diff/types";
import styles from "./SplitDiff.module.css";

export interface SplitDiffProps {
  rows: readonly SplitRow[];
  label: string;
}

function CellText({ cell }: { cell: SplitCell }) {
  if (!cell.changed) return <>{cell.text}</>;
  const { start, end } = cell.changed;
  return (
    <>
      {cell.text.slice(0, start)}
      <mark className={styles.changed}>{cell.text.slice(start, end)}</mark>
      {cell.text.slice(end)}
    </>
  );
}

function Side({ cell }: { cell: SplitCell | null }) {
  if (!cell) {
    return (
      <>
        <span className={styles.number} data-kind="empty" />
        <span className={styles.text} data-kind="empty" />
      </>
    );
  }
  return (
    <>
      <span className={styles.number} data-kind={cell.kind}>
        {cell.number}
      </span>
      <span className={styles.text} data-kind={cell.kind}>
        <CellText cell={cell} />
      </span>
    </>
  );
}

const Row = memo(function Row({ row }: { row: SplitRow }) {
  if (row.type === "hunk") {
    return (
      <div className={styles.hunk} role="listitem">
        {row.header}
      </div>
    );
  }
  return (
    <div className={styles.row} role="listitem">
      <Side cell={row.left} />
      <Side cell={row.right} />
    </div>
  );
});

/** Side-by-side diff: the previous version on the left, the changed version on the right. */
export function SplitDiff({ rows, label }: SplitDiffProps) {
  return (
    <div className={styles.table} role="list" aria-label={label}>
      {rows.map((row) => (
        <Row key={row.key} row={row} />
      ))}
    </div>
  );
}
