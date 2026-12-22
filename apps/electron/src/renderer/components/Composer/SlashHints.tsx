import { AnimatePresence, motion } from "motion/react";
import { cx } from "../../lib/cx";
import { popover } from "../../theme/motion";
import type { ComposerHint, SlashHintsPlacement } from "./model";
import styles from "./SlashHints.module.css";

export interface SlashHintsProps {
  id: string;
  open: boolean;
  label: string;
  matches: readonly ComposerHint[];
  message?: string | null;
  activeIndex: number;
  placement?: SlashHintsPlacement;
  onPick(index: number): void;
}

export function SlashHints({ id, open, label, matches, message = null, activeIndex, placement = "above", onPick }: SlashHintsProps) {
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="hints"
          id={id}
          role="listbox"
          aria-label={label}
          className={cx(styles.hints, styles[placement])}
          variants={popover}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          {matches.map((match, index) => (
            <div
              key={match.id}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              className={cx(styles.row, index === activeIndex && styles.active)}
              onMouseDown={(event) => {
                event.preventDefault();
                onPick(index);
              }}
            >
              <span className={styles.command} data-private={match.redact || undefined}>
                {match.label}
              </span>
              {match.description ? <span className={styles.description} data-private={match.redact || undefined}>{match.description}</span> : null}
              {match.tag ? <span className={styles.tag}>{match.tag}</span> : null}
            </div>
          ))}
        </motion.div>
      ) : message ? (
        <motion.div
          key="message"
          role="status"
          className={cx(styles.hints, styles[placement])}
          variants={popover}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          <div className={styles.message}>{message}</div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
