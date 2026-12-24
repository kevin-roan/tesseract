import type { Provider } from "@tesseract/protocol";
import type { Ref } from "react";
import { LIST_LABELS } from "./labels";
import { ProviderListItem } from "./ProviderListItem";
import styles from "./ProvidersPreferences.module.css";

export interface ProviderListProps {
  providers: readonly Provider[];
  selectedId: string;
  onSelect(id: string): void;
  onEnable(id: string, enabled: boolean): void;
  ref?: Ref<HTMLElement>;
}

export function ProviderList({ providers, selectedId, onSelect, onEnable, ref }: ProviderListProps) {
  return (
    <nav ref={ref} aria-label={LIST_LABELS.title} className={styles.master}>
      <ul className={styles.list}>
        {providers.map((provider) => (
          <ProviderListItem
            key={provider.id}
            provider={provider}
            selected={provider.id === selectedId}
            onSelect={() => onSelect(provider.id)}
            onEnable={(enabled) => onEnable(provider.id, enabled)}
          />
        ))}
      </ul>
    </nav>
  );
}
