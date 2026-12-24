import { AnimatePresence, motion } from "motion/react";
import { useMemo, type ReactNode } from "react";
import { cx } from "../../lib/cx";
import { reveal, transition } from "../../theme/motion";
import { useExitInert } from "../Presence/use-exit-inert";
import { RowListContext } from "../Row";
import { ANIMATED_ITEMS_LIMIT, SHOW_MORE_LABEL } from "./constants";
import styles from "./KeyedList.module.css";
import { usePagedItems } from "./use-paged-items";

export interface KeyedListProps<T> {
  items: readonly T[];
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => ReactNode;
  divided?: boolean;
  label?: string;
  className?: string;
}

export function KeyedList<T>({ items, getKey, renderItem, divided = false, label, className }: KeyedListProps<T>) {
  const context = useMemo(() => ({ divided }), [divided]);
  const { shown, hidden, pageKey, endRef, showMore } = usePagedItems(items);
  if (items.length === 0) return null;
  const animated = items.length <= ANIMATED_ITEMS_LIMIT;
  return (
    <RowListContext.Provider value={context}>
      <div role="list" aria-label={label} className={cx(styles.list, divided && styles.divided, className)}>
        {animated ? (
          <AnimatePresence initial={false}>
            {shown.map((item, index) => (
              <KeyedListItem key={getKey(item, index)}>{renderItem(item, index)}</KeyedListItem>
            ))}
          </AnimatePresence>
        ) : (
          shown.map((item, index) => (
            <div key={getKey(item, index)} role="listitem" className={cx(styles.item, styles.static)}>
              {renderItem(item, index)}
            </div>
          ))
        )}
        {hidden > 0 ? (
          <button key={pageKey} ref={endRef} type="button" className={styles.more} onClick={showMore}>
            {SHOW_MORE_LABEL(hidden)}
          </button>
        ) : null}
      </div>
    </RowListContext.Provider>
  );
}

function KeyedListItem({ children }: { children: ReactNode }) {
  const ref = useExitInert();
  return (
    <motion.div
      ref={ref}
      role="listitem"
      className={styles.item}
      variants={reveal}
      initial="initial"
      animate="animate"
      exit="exit"
      layout="position"
      transition={transition.fast}
    >
      {children}
    </motion.div>
  );
}
