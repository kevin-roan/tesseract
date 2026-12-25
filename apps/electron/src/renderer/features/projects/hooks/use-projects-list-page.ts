import { useCallback, useMemo } from "react";
import type { PillTab } from "../../../components/PillTabs";
import { usePreferencesRoute } from "../../../app/navigation";
import { useConnectionActions } from "../../../app/connection";
import { LIST_TABS } from "../constants";
import { LIST_TAB_LABELS } from "../labels";
import type { ListStateAction } from "../list-view";
import type { CardModel } from "../types";
import { useHideProject } from "./use-hide-project";
import { useProjectSearch } from "./use-project-search";
import { useProjectsList } from "./use-projects-list";

interface Options {
  onAsk(id?: string): void;
  onCreate(): void;
}

export function useProjectsListPage({ onAsk, onCreate }: Options) {
  const list = useProjectsList();
  const search = useProjectSearch(list.setQuery);
  const connection = useConnectionActions();
  const hideProject = useHideProject();
  const { setTab } = list;
  const { openPreferences } = usePreferencesRoute();

  const tabs = useMemo<PillTab[]>(
    () => LIST_TABS.map((id) => ({ id, label: LIST_TAB_LABELS[id], count: list.view.counts[id] })),
    [list.view.counts],
  );

  const onAction = useCallback(
    (action: ListStateAction) => {
      if (action === "preferences") openPreferences("connection");
      else if (action === "retry") connection.refresh();
      else if (action === "create") onCreate();
      else if (action === "ask") onAsk();
      else if (action === "showHidden") setTab("hidden");
      else search.clear();
    },
    [openPreferences, connection, onCreate, onAsk, search, setTab],
  );

  const onToggleHidden = useCallback((card: CardModel) => void hideProject({ id: card.id, name: card.title }, !card.hidden), [hideProject]);

  return { list, search, tabs, onAction, onToggleHidden };
}
