import type { ProviderModel, UpdateProvider } from "@tesseract/protocol";
import { useState } from "react";
import type { ProviderGroupProps } from "../editor/types";
import { MODEL_FILTER_MINIMUM, MODEL_PAGE_SIZE } from "../constants";
import { addCustomModel, customModelError, filterModels, moveModel, removeCustomModel, setFavorite, setHidden } from "./model";
import { useMoveFocus } from "./use-move-focus";

export function useModelsGroup({ provider, editor }: ProviderGroupProps) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(MODEL_PAGE_SIZE);
  const [checked, setChecked] = useState(false);
  const { listRef, moved } = useMoveFocus(provider.models);
  const filterable = provider.models.length >= MODEL_FILTER_MINIMUM;
  const filtering = filterable && query.trim() !== "";
  const matches = filtering ? filterModels(provider.models, query) : provider.models;
  const customId = (editor.draft.customModel ?? "").trim();
  const customError = customId ? customModelError(provider, customId) : null;

  const save = (body: UpdateProvider | null) => {
    if (body) void editor.save(body);
  };

  return {
    listRef,
    query,
    setQuery,
    filterable,
    filtering,
    matches,
    shown: matches.slice(0, limit),
    rest: Math.max(0, matches.length - limit),
    showMore: () => setLimit((count) => count + MODEL_PAGE_SIZE),
    favorite: (model: ProviderModel) => save(setFavorite(provider, model.id, !model.favorite)),
    toggleHidden: (model: ProviderModel) => save(setHidden(provider, [model], !model.hidden)),
    hideMatches: (hidden: boolean) => save(setHidden(provider, matches, hidden)),
    move: (model: ProviderModel, step: -1 | 1) => {
      moved(model.id, step);
      save(moveModel(provider, model.id, step));
    },
    remove: (model: ProviderModel) => save(removeCustomModel(provider, model.id)),
    custom: {
      value: editor.draft.customModel ?? "",
      error: checked ? customError : null,
      canAdd: customId !== "" && !editor.saving,
      change: (customModel: string) => {
        setChecked(false);
        editor.edit({ customModel });
      },
      add: () => {
        if (!customId || editor.saving) return;
        setChecked(true);
        if (!customError) void editor.save(addCustomModel(provider, customId), "customModel").then(() => setChecked(false));
      },
    },
  };
}
