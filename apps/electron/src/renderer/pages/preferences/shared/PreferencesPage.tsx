import type { ReactNode } from "react";
import { cx } from "../../../lib/cx";
import styles from "./PreferencesPage.module.css";

export interface PreferencesPageProps {
  /** Uses the full width of the dialog, for a list with its details next to it. */
  wide?: boolean;
  children: ReactNode;
}

export function PreferencesPage({ wide = false, children }: PreferencesPageProps) {
  return <div className={cx(styles.page, wide ? styles.wide : null)}>{children}</div>;
}
