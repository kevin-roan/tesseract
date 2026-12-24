import type { Provider } from "@tesseract/protocol";
import { ProviderMark } from "../../../components/ProviderMark";
import { Switch } from "../../../components/Switch";
import { Text } from "../../../components/Text";
import { ToneDot } from "../../../components/ToneDot";
import { providerStatus } from "../../../features/providers";
import { LIST_MARK_SIZE } from "./constants";
import { LIST_LABELS as L } from "./labels";
import styles from "./ProvidersPreferences.module.css";

export interface ProviderListItemProps {
  provider: Provider;
  selected: boolean;
  onSelect(): void;
  onEnable(enabled: boolean): void;
}

export function ProviderListItem({ provider, selected, onSelect, onEnable }: ProviderListItemProps) {
  const { headline, tone } = providerStatus(provider);
  return (
    <li className={styles.item} data-selected={selected || undefined}>
      <button type="button" className={styles.itemButton} aria-current={selected || undefined} onClick={onSelect}>
        <ProviderMark provider={provider} size={LIST_MARK_SIZE} />
        <span className={styles.itemText}>
          <span className={styles.itemName}>
            <Text variant="label">{provider.name}</Text>
            {provider.version ? (
              <Text variant="caption" color="text-tertiary">
                {L.version(provider.version)}
              </Text>
            ) : null}
          </span>
          <span className={styles.itemStatus}>
            <ToneDot tone={tone} size={6} />
            <Text variant="caption" color="text-secondary">
              {headline}
            </Text>
          </span>
        </span>
      </button>
      <Switch checked={provider.enabled} label={L.enable(provider.name)} onChange={onEnable} />
    </li>
  );
}
