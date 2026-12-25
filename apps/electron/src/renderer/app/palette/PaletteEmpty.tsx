import { Icon } from "../../components/Icon";
import { PALETTE_LABELS } from "./labels";
import styles from "./CommandPalette.module.css";

export interface PaletteEmptyProps {
  query: string;
  /** The conversation search rather than the command menu. */
  conversations?: boolean;
  /** Shown instead of "No results", e.g. while messages are searched. */
  status?: string | null;
}

export function PaletteEmpty({ query, conversations = false, status = null }: PaletteEmptyProps) {
  const blank = query.trim() === "";
  return (
    <div className={styles.empty} role="status">
      <Icon name="search" color="text-tertiary" />
      <span className={styles.emptyTitle}>{status ?? (conversations && blank ? PALETTE_LABELS.noConversations : PALETTE_LABELS.empty(query.trim()))}</span>
      {status ? null : <span className={styles.emptyHint}>{conversations ? PALETTE_LABELS.searchEmptyHint : PALETTE_LABELS.emptyHint}</span>}
    </div>
  );
}
