import { cx } from "../../lib/cx";
import styles from "./BrandWordmark.module.css";

export interface BrandWordmarkProps {
  name: string;
  className?: string;
}

export function BrandWordmark({ name, className }: BrandWordmarkProps) {
  return <span className={cx(styles.wordmark, className)}>{name}</span>;
}
