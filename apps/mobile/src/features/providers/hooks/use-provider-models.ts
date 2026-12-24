import { useCallback, useMemo, useState } from "react";
import { ArrowDownIcon, ArrowLineUpIcon, ArrowUpIcon, TrashIcon } from "phosphor-react-native";
import type { Provider, ProviderModel } from "@tesseract/protocol";

import type { MenuItem } from "@/components/ui/menu";

import { MODELS_PREVIEW } from "../utils/constants";
import { PROVIDER_COPY } from "../utils/content";
import { customModels, findModels, modelIdError, movedModels, toggledFavorites, toggledHidden, type ModelMove } from "../utils/models";
import type { ProviderUpdate } from "./use-provider-update";

const NO_MODELS: ProviderModel[] = [];

/** The provider's models: which are listed, in what order, and the ones the user added. */
export function useProviderModels(provider: Provider | undefined, { save, saving, pending }: ProviderUpdate) {
  const models = provider?.models ?? NO_MODELS;
  const agent = provider?.agent;
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);

  const found = useMemo(() => findModels(models, query), [models, query]);
  const shown = expanded ? found : found.slice(0, MODELS_PREVIEW);

  const toggleFavorite = useCallback((id: string) => save("models", { favoriteModels: toggledFavorites(models, id) }), [models, save]);
  const toggleHidden = useCallback((id: string) => save("models", { hiddenModels: toggledHidden(models, id) }), [models, save]);
  const move = useCallback(
    (id: string, to: ModelMove) => {
      const modelOrder = movedModels(models, id, to);
      if (modelOrder) save("models", { modelOrder });
    },
    [models, save],
  );
  const remove = useCallback(
    (id: string) => save("models", { customModels: customModels(models).filter((model) => model.id !== id) }),
    [models, save],
  );

  const openMenu = useCallback((id: string) => {
    setMenuId(id);
    setMenuVisible(true);
  }, []);
  const closeMenu = useCallback(() => setMenuVisible(false), []);
  const target = models.find((model) => model.id === menuId);
  const menuItems = useMemo<MenuItem[]>(() => {
    if (!target) return [];
    const { id, custom } = target;
    const first = models[0]?.id === id;
    return [
      { id: "top", label: PROVIDER_COPY.modelTop, icon: ArrowLineUpIcon, disabled: first, onPress: () => move(id, "top") },
      { id: "up", label: PROVIDER_COPY.modelUp, icon: ArrowUpIcon, disabled: first, onPress: () => move(id, "up") },
      { id: "down", label: PROVIDER_COPY.modelDown, icon: ArrowDownIcon, disabled: models.at(-1)?.id === id, onPress: () => move(id, "down") },
      ...(custom ? [{ id: "remove", label: PROVIDER_COPY.modelRemove, icon: TrashIcon, destructive: true, onPress: () => remove(id) }] : []),
    ];
  }, [target, models, move, remove]);

  const changeDraft = useCallback((text: string) => {
    setDraft(text);
    setDraftError(null);
  }, []);
  const add = useCallback(() => {
    const id = draft.trim();
    if (!agent || !id) return;
    const issue = modelIdError(models, agent, id);
    setDraftError(issue);
    if (!issue) save("model-add", { customModels: [...customModels(models), { id }] }, () => setDraft(""));
  }, [draft, agent, models, save]);

  return {
    items: shown,
    total: models.length,
    query,
    setQuery,
    searchable: models.length > MODELS_PREVIEW,
    showAll: shown.length < found.length ? { count: found.length, onPress: () => setExpanded(true) } : null,
    pending,
    toggleFavorite,
    toggleHidden,
    openMenu,
    menu: { visible: menuVisible, title: target?.label, items: menuItems, onClose: closeMenu },
    draft: { value: draft, onChange: changeDraft, error: draftError, add, adding: saving === "model-add" },
  };
}

export type ProviderModelsState = ReturnType<typeof useProviderModels>;
