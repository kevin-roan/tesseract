import type { ReactNode } from "react";
import { cx } from "../../lib/cx";
import { useScrollFade } from "./use-scroll-fade";
import styles from "./ScrollRow.module.css";

export interface ScrollRowProps {
  children: ReactNode;
  hidden?: boolean;
  className?: string;
}

export function ScrollRow({ children, hidden, className }: ScrollRowProps) {
  const scroll = useScrollFade(true);
  return (
    <div
      ref={scroll.ref}
      className={cx(styles.track, className)}
      hidden={hidden}
      data-fade-start={scroll.fadeStart || undefined}
      data-fade-end={scroll.fadeEnd || undefined}
      onWheel={scroll.onWheel}
      onScroll={scroll.onScroll}
    >
      <div className={styles.row}>{children}</div>
    </div>
  );
}
