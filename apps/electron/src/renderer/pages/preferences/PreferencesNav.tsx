import type { KeyboardEvent, ReactNode } from "react";
import type { PreferencesSectionId } from "../../../shared/routes";
import type { PreferencesSectionDefinition } from "../../app/define";
import { Kbd } from "../../components/Kbd";
import { SearchField } from "../../components/SearchField";
import { Text } from "../../components/Text";
import { cx } from "../../lib/cx";
import { SEARCH_KEY } from "./constants";
import { PREFERENCES_GROUP_LABELS, PREFERENCES_LABELS } from "./labels";
import { groupSections } from "./model";
import { PreferencesNavRow } from "./PreferencesNavRow";
import { SettingsSearchResults } from "./SettingsSearchResults";
import type { SettingsSearch } from "./use-settings-search";
import styles from "./PreferencesDialog.module.css";

export interface PreferencesNavProps {
  title: string;
  sections: readonly PreferencesSectionDefinition[];
  selected: PreferencesSectionId;
  search: SettingsSearch;
  onSelect(id: PreferencesSectionId): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
  footer?: ReactNode;
}

export function PreferencesNav({ title, sections, selected, search, onSelect, onKeyDown, footer }: PreferencesNavProps) {
  return (
    <nav className={cx(styles.nav, "to-no-drag")} aria-label={title} onKeyDown={search.onNavKeyDown}>
      <SearchField
        inputRef={search.inputRef}
        value={search.query}
        onChange={search.search}
        placeholder={PREFERENCES_LABELS.search}
        aria-label={PREFERENCES_LABELS.searchLabel}
        className={styles.search}
        hint={<Kbd keys={SEARCH_KEY} size="sm" />}
      />
      {search.active ? (
        <SettingsSearchResults matches={search.matches} selected={selected} onSelect={search.select} />
      ) : (
        <div className={styles.navList} role="tablist" aria-orientation="vertical" onKeyDown={onKeyDown}>
          {groupSections(sections).map((group) => (
            <div key={group.id} className={styles.navGroup} data-group={group.id} role="presentation">
              {PREFERENCES_GROUP_LABELS[group.id] ? (
                <Text variant="overline" color="text-tertiary" className={styles.overline}>
                  {PREFERENCES_GROUP_LABELS[group.id]}
                </Text>
              ) : null}
              {group.sections.map((section) => {
                const active = section.id === selected;
                return (
                  <PreferencesNavRow
                    key={section.id}
                    section={section}
                    active={active}
                    role="tab"
                    data-section={section.id}
                    aria-selected={active}
                    tabIndex={active ? 0 : -1}
                    onClick={() => onSelect(section.id)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      )}
      {footer ? <div className={styles.navFooter}>{footer}</div> : null}
    </nav>
  );
}
