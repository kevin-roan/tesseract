import type { PreferencesSectionId } from "../../../shared/routes";
import { PREFERENCES_GROUP_IDS, type PreferencesGroupId, type PreferencesSectionDefinition } from "../../app/define";
import { SEARCH_ENTRIES_PER_SECTION } from "./constants";

export interface PreferencesNavGroup {
  id: PreferencesGroupId;
  sections: PreferencesSectionDefinition[];
}

export interface SettingEntry<T = HTMLElement> {
  title: string;
  target: T;
}

export interface SettingsMatch<T = HTMLElement> {
  section: PreferencesSectionDefinition;
  entries: SettingEntry<T>[];
}

export function groupSections(sections: readonly PreferencesSectionDefinition[]): PreferencesNavGroup[] {
  return PREFERENCES_GROUP_IDS.map((id) => ({ id, sections: sections.filter((section) => section.group === id) })).filter((group) => group.sections.length > 0);
}

function wordsOf(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Sections matching every word by title or keyword, plus the settings on their pages whose own title has at least one
 * of the words (the section title may supply the others, as in "claude token").
 */
export function searchSettings<T>(
  sections: readonly PreferencesSectionDefinition[],
  entriesOf: (id: PreferencesSectionId) => readonly SettingEntry<T>[],
  query: string,
): SettingsMatch<T>[] {
  const words = wordsOf(query);
  if (words.length === 0) return [];
  return sections.flatMap((section) => {
    const sectionTitle = section.title.toLowerCase();
    const sectionText = [sectionTitle, ...(section.keywords ?? [])].join(" ");
    const seen = new Set([sectionTitle]);
    const entries = entriesOf(section.id).filter((entry) => {
      const title = entry.title.toLowerCase();
      if (seen.has(title) || !words.some((word) => title.includes(word)) || !words.every((word) => `${sectionTitle} ${title}`.includes(word))) return false;
      seen.add(title);
      return true;
    });
    if (entries.length === 0 && !words.every((word) => sectionText.includes(word))) return [];
    return [{ section, entries: entries.slice(0, SEARCH_ENTRIES_PER_SECTION) }];
  });
}
