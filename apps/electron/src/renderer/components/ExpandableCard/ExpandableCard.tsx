import { useId, type ReactNode, type Ref } from "react";
import { cx } from "../../lib/cx";
import { Icon } from "../Icon";
import { Reveal } from "../Reveal";
import { Text } from "../Text";
import styles from "./ExpandableCard.module.css";

export interface ExpandableCardProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  caption?: ReactNode;
  status?: ReactNode;
  /** Buttons beside the toggle; clicking them does not expand the card. */
  actions?: ReactNode;
  /** Stays visible under the header while the card is collapsed. */
  footer?: ReactNode;
  children?: ReactNode;
  highlighted?: boolean;
  role?: string;
  ref?: Ref<HTMLElement>;
  className?: string;
}

export function ExpandableCard({
  title,
  open,
  onToggle,
  caption,
  status,
  actions,
  footer,
  children,
  highlighted = false,
  role,
  ref,
  className,
}: ExpandableCardProps) {
  const contentId = useId();
  return (
    <article ref={ref} role={role} className={cx(styles.card, className)} data-open={open || undefined} data-highlighted={highlighted || undefined}>
      <header className={styles.header}>
        <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={contentId} onClick={onToggle}>
          <Icon name="caret-right" color="text-tertiary" className={styles.chevron} />
          <span className={styles.heading}>
            <Text variant="bodyStrong" title={title}>
              {title}
            </Text>
            {caption ? <span className={styles.caption}>{caption}</span> : null}
          </span>
          {status}
        </button>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </header>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
      <Reveal open={open} id={contentId}>
        <div className={styles.content}>{children}</div>
      </Reveal>
    </article>
  );
}
