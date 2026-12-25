import { useRef, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { OverlayScrollbar } from "../OverlayScrollbar";
import styles from "./DialogPanes.module.css";

export interface DialogPanesProps {
  children: ReactNode;
}

/** Side-by-side panes filling a `flush` dialog; they stack in a narrow window. */
export function DialogPanes({ children }: DialogPanesProps) {
  return <div className={styles.panes}>{children}</div>;
}

export interface DialogPaneProps {
  children: ReactNode;
  /** `side` is the narrower, tinted pane. */
  kind?: "side" | "main";
  /** Off when something inside the pane scrolls instead. */
  scroll?: boolean;
}

export function DialogPane({ children, kind = "main", scroll = true }: DialogPaneProps) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div className={cx(styles.pane, styles[kind])}>
      <div ref={ref} className={cx(styles.content, scroll && styles.scroll)}>
        {children}
      </div>
      {scroll ? <OverlayScrollbar target={ref} /> : null}
    </div>
  );
}
