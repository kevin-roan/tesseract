import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { PreferencesSectionId } from "../../../shared/routes";
import type { PreferencesSectionDefinition } from "../../app/define";
import { EDITABLE_SELECTOR, NAV_KEYS, SEARCH_KEY } from "./constants";
import { searchSettings, type SettingEntry, type SettingsMatch } from "./model";
import { revealSetting, settingEntries } from "./setting-dom";

export interface SettingsSearchOptions {
  open: boolean;
  sections: readonly PreferencesSectionDefinition[];
  currentId: PreferencesSectionId | null;
  bodyRef: RefObject<HTMLElement | null>;
  sheetRef: RefObject<HTMLElement | null>;
  onSelect(id: PreferencesSectionId): void;
}

interface PendingReveal {
  section: PreferencesSectionId;
  target: HTMLElement;
}

export function useSettingsSearch({ open, sections, currentId, bodyRef, sheetRef, onSelect }: SettingsSearchOptions) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<SettingsMatch[]>([]);
  const [pending, setPending] = useState<PendingReveal | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const active = query.trim() !== "";

  const search = useCallback(
    (next: string) => {
      setQuery(next);
      setMatches(searchSettings(sections, (id) => settingEntries(bodyRef.current, id), next));
    },
    [bodyRef, sections],
  );
  const clear = useCallback(() => search(""), [search]);

  useEffect(() => {
    if (open) return;
    setQuery("");
    setMatches([]);
    setPending(null);
  }, [open]);

  useEffect(() => {
    if (!pending || pending.section !== currentId) return;
    revealSetting(pending.target);
    setPending(null);
  }, [currentId, pending]);

  const select = useCallback(
    (id: PreferencesSectionId, entry?: SettingEntry) => {
      setPending(entry ? { section: id, target: entry.target } : null);
      onSelect(id);
    },
    [onSelect],
  );

  const onSheetKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const target = event.target as Element;
      if (event.key !== SEARCH_KEY || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!sheetRef.current?.contains(target) || target.closest(EDITABLE_SELECTOR)) return;
      event.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    },
    [sheetRef],
  );

  const onNavKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (!active || event.nativeEvent.isComposing) return;
      const results = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-result]"));
      const inInput = event.target === inputRef.current;
      if (inInput && event.key === "Enter") {
        const first = matches[0];
        if (!first) return;
        event.preventDefault();
        select(first.section.id, first.entries[0]);
        return;
      }
      if (event.key !== NAV_KEYS.next && event.key !== NAV_KEYS.previous) return;
      const index = results.indexOf(event.target as HTMLElement);
      if (!inInput && index === -1) return;
      event.preventDefault();
      if (event.key === NAV_KEYS.next) results[Math.min(index + 1, results.length - 1)]?.focus();
      else if (index > 0) results[index - 1]?.focus();
      else inputRef.current?.focus();
    },
    [active, matches, select],
  );

  return { query, active, matches, inputRef, search, clear, select, onSheetKeyDown, onNavKeyDown };
}

export type SettingsSearch = ReturnType<typeof useSettingsSearch>;
