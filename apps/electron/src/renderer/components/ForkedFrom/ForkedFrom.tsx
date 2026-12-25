import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { Text } from "../Text";
import { isTruncated, Tooltip } from "../Tooltip";
import { FORKED_FROM } from "./constants";
import { FORKED_FROM_LABELS as L } from "./labels";
import { forkText, type ForkOrigin } from "./model";
import styles from "./ForkedFrom.module.css";

export interface ForkedFromProps {
  /** Nothing shows for a chat that is not a fork. */
  fork: ForkOrigin | null | undefined;
  /** Makes the original's title a link; leave out inside a row that is a button itself. */
  onOpen?: (() => void) | null;
  className?: string;
}

/** GitHub's "forked from …" line, for a chat that began as a fork of another one. */
export function ForkedFrom({ fork, onOpen, className }: ForkedFromProps) {
  if (!fork) return null;
  const { title } = fork;
  return (
    <span className={cx(styles.root, className)}>
      <Icon name="fork" size={FORKED_FROM.iconSize} color="text-tertiary" className={styles.icon} />
      <Tooltip label={forkText(fork)} shouldShow={isTruncated}>
        <Text variant="caption" color="text-tertiary">
          {L.prefix}{" "}
          {title && onOpen ? (
            <button type="button" className={styles.link} aria-label={forkText(fork)} data-private="" onClick={onOpen}>
              {title}
            </button>
          ) : (
            <span className={styles.origin} data-private={title ? "" : undefined}>
              {title ?? L.unknown}
            </span>
          )}
        </Text>
      </Tooltip>
    </span>
  );
}
