import type { Provider } from "@tesseract/protocol";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rectAnchor, type AnchorRect } from "../../../components/ActionMenu";
import { AGENT_MODEL_PICKER_LABELS as L } from "../../../features/agents/labels";
import { filterOptions } from "../../../features/agents/model";
import { favoriteGroups, modelOptions, providerIssue, searchModels, type ModelGroup } from "../../../features/agents/providers";
import { FAVORITES_KEY, MODEL_SEARCH_MIN_OPTIONS } from "./constants";

export interface UseAgentModelPickerOptions {
  providers: readonly Provider[];
  provider: Provider | null;
  model: string;
  manage: (() => void) | null;
  onPick(provider: Provider, model: string): void;
}

export function useAgentModelPicker({ providers, provider, model, manage, onPick }: UseAgentModelPickerOptions) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [browsingKey, setBrowsingKey] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const isOpen = anchor !== null;

  const favorites = useMemo(() => favoriteGroups(providers), [providers]);
  const single = providers.length === 1;
  const searching = query.trim() !== "";
  const onFavorites = browsingKey === FAVORITES_KEY && favorites.length > 0;
  const browsed = onFavorites ? null : (providers.find(({ id }) => id === browsingKey) ?? provider ?? providers[0] ?? null);
  const issue = browsed && (single || !searching) ? providerIssue(browsed) : null;
  const browsedOptions = useMemo(() => (browsed ? modelOptions(browsed, browsed.id === provider?.id ? model : "") : []), [browsed, provider?.id, model]);

  const groups = useMemo<readonly ModelGroup[]>(() => {
    if (searching && !single) return searchModels(providers, query);
    if (onFavorites) return favorites;
    if (!browsed || issue !== null) return [];
    const options = filterOptions(browsedOptions, query);
    return options.length > 0 ? [{ provider: browsed, options }] : [];
  }, [searching, single, providers, query, onFavorites, favorites, browsed, issue, browsedOptions]);

  const modelLabel = useMemo(() => (provider ? (modelOptions(provider, model).find(({ id }) => id === model)?.label ?? "") : ""), [provider, model]);
  const triggerLabel = provider ? L.trigger(provider.name, modelLabel) : L.none;

  const close = useCallback(() => setAnchor(null), []);
  const toggle = useCallback(() => {
    const trigger = triggerRef.current;
    if (anchor || !trigger) return setAnchor(null);
    setBrowsingKey(provider?.id ?? null);
    setQuery("");
    setAnchor(rectAnchor(trigger.getBoundingClientRect()));
  }, [anchor, provider?.id]);

  const browse = useCallback((key: string) => {
    setBrowsingKey(key);
    setQuery("");
    searchRef.current?.focus();
  }, []);

  const pick = useCallback(
    (picked: Provider, id: string) => {
      close();
      if (picked.id !== provider?.id || id !== model) onPick(picked, id);
    },
    [close, provider?.id, model, onPick],
  );

  const openSettings = useMemo(
    () =>
      manage &&
      (() => {
        close();
        manage();
      }),
    [manage, close],
  );

  useEffect(() => {
    if (!isOpen) return;
    const frame = requestAnimationFrame(() => {
      const target = searchRef.current ?? listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]') ?? listRef.current?.querySelector<HTMLElement>("[role=option]");
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  return {
    triggerRef,
    searchRef,
    listRef,
    anchor,
    isOpen,
    browsed,
    onFavorites,
    hasFavorites: favorites.length > 0,
    issue,
    groups,
    /** The rail has only logos, so the list names the provider. */
    titled: !single,
    searchable: !single ? providers.length > 0 : issue === null && browsedOptions.length >= MODEL_SEARCH_MIN_OPTIONS,
    query,
    setQuery,
    triggerLabel,
    triggerIssue: provider ? providerIssue(provider) : null,
    openSettings,
    toggle,
    close,
    browse,
    pick,
  };
}
