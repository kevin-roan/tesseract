import { useShortcutKeys } from "../../app/shortcuts/use-keymap";
import { ActionButton } from "../../components/ActionButton";
import { PANEL_LABELS } from "../../features/terminals/labels";
import styles from "./ZoomBadge.module.css";

export interface ZoomBadgeProps {
  onUnzoom(): void;
}

export function ZoomBadge({ onUnzoom }: ZoomBadgeProps) {
  const shortcut = useShortcutKeys();
  return (
    <div className={styles.badge}>
      <ActionButton size="sm" icon="fit" label={PANEL_LABELS.zoomed} tooltip={PANEL_LABELS.unzoom} shortcut={shortcut("paneZoom")} onClick={onUnzoom} />
    </div>
  );
}
