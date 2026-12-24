import type { Provider } from "@tesseract/protocol";
import { ActionButton } from "../../../components/ActionButton";
import { IconButton } from "../../../components/IconButton";
import { SettingsGroup } from "../../../components/PreferenceRows";
import { Text } from "../../../components/Text";
import { PROVIDERS_LABELS as L } from "./labels";
import { checkedLabel } from "./model";
import styles from "./ProvidersPreferences.module.css";

export interface ProvidersHeaderProps {
  providers: readonly Provider[];
  now: number;
  ready: boolean;
  refreshing: boolean;
  onRefresh(): void;
  onAdd(): void;
}

export function ProvidersHeader({ providers, now, ready, refreshing, onRefresh, onAdd }: ProvidersHeaderProps) {
  return (
    <SettingsGroup
      title={L.title}
      description={L.description}
      headerSuffix={
        <div className={styles.headerActions}>
          <span role="status">
            <Text variant="caption" color="text-tertiary">
              {refreshing ? L.checking : checkedLabel(providers, now)}
            </Text>
          </span>
          <IconButton icon="refresh" label={L.refresh} size={28} disabled={!ready || refreshing} onClick={onRefresh} />
          <ActionButton icon="add" label={L.add} disabled={!ready} onClick={onAdd} />
        </div>
      }
    />
  );
}
