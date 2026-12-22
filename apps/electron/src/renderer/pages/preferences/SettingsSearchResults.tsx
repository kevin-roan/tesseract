import { Text } from "../../components/Text";
import type { PreferencesSectionId } from "../../../shared/routes";
import { PREFERENCES_LABELS } from "./labels";
import type { SettingEntry, SettingsMatch } from "./model";
import { PreferencesNavRow } from "./PreferencesNavRow";
import styles from "./PreferencesDialog.module.css";

export interface SettingsSearchResultsProps {
  matches: readonly SettingsMatch[];
  selected: PreferencesSectionId;
  onSelect(id: PreferencesSectionId, entry?: SettingEntry): void;
}

export function SettingsSearchResults({ matches, selected, onSelect }: SettingsSearchResultsProps) {
  return (
    <div className={styles.navList} role="group" aria-label={PREFERENCES_LABELS.results}>
      {matches.length === 0 ? (
        <Text color="text-tertiary" className={styles.noResults}>
          {PREFERENCES_LABELS.noResults}
        </Text>
      ) : null}
      {matches.map(({ section, entries }) => (
        <div key={section.id} className={styles.navGroup}>
          <PreferencesNavRow section={section} active={section.id === selected} data-result="" onClick={() => onSelect(section.id)} />
          {entries.map((entry) => (
            <button key={entry.title} type="button" data-result="" className={styles.resultRow} onClick={() => onSelect(section.id, entry)}>
              {entry.title}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
