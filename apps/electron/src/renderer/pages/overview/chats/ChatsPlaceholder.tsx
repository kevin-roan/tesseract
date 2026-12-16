import { EmptyState } from "../../../components/EmptyState";
import { SkeletonRows } from "../../../components/Skeleton";
import type { ChatsPlaceholder as Placeholder } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { SKELETON_ROWS } from "./constants";
import styles from "./Chats.module.css";

export interface ChatsPlaceholderProps {
  placeholder: NonNullable<Placeholder>;
  onClear(): void;
  onNewChat(): void;
}

export function ChatsPlaceholder({ placeholder, onClear, onNewChat }: ChatsPlaceholderProps) {
  if (placeholder.kind === "loading") return <SkeletonRows rows={SKELETON_ROWS} label={L.loading} className={styles.skeleton} />;
  return (
    <EmptyState
      icon={placeholder.canClear ? "search" : "chat"}
      title={placeholder.title}
      message={placeholder.message}
      actionLabel={placeholder.canClear ? L.clear : L.newChat}
      onAction={placeholder.canClear ? onClear : onNewChat}
      className={styles.empty}
    />
  );
}
