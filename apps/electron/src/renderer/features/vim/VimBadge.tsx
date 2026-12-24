import type { RefObject } from "react";
import { cx } from "../../lib/cx";
import { useVimStatus } from "./hooks/use-vim-status";
import styles from "./VimBadge.module.css";

export interface VimBadgeProps {
  fieldRef: RefObject<Element | null>;
  className?: string;
}

export function VimBadge({ fieldRef, className }: VimBadgeProps) {
  const status = useVimStatus(fieldRef);
  return status === null ? null : <span className={cx(styles.badge, className)}>{status}</span>;
}
