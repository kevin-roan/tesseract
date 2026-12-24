import { useCallback, useRef } from "react";
import { ActionButton } from "../../../components/ActionButton";
import { PillTabs } from "../../../components/PillTabs";
import { Presence } from "../../../components/Presence";
import { SearchField } from "../../../components/SearchField";
import { SegmentedControl } from "../../../components/SegmentedControl";
import { ALL_PROJECTS_KEY } from "../../../features/agents/constants";
import type { OverviewChatsModel } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { FilterMenu } from "./FilterMenu";
import { useChatsToolbar } from "./use-chats-toolbar";
import { useSearchShortcut } from "./use-search-shortcut";
import styles from "./Chats.module.css";

export interface ChatsToolbarProps {
  model: OverviewChatsModel;
}

export function ChatsToolbar({ model }: ChatsToolbarProps) {
  const { filters, statusOptions, setStatus } = model;
  const options = useChatsToolbar(model);
  const searchRef = useRef<HTMLInputElement>(null);
  useSearchShortcut(searchRef);
  const pickStatus = useCallback(
    (id: string) => {
      const option = statusOptions.find((candidate) => candidate.id === id);
      if (option) setStatus(option.id);
    },
    [setStatus, statusOptions],
  );
  const blurSearch = useCallback(() => searchRef.current?.blur(), []);
  const chatsView = filters.view === "chats";
  return (
    <div role="group" aria-label={L.toolbar} className={styles.toolbar}>
      <div className={styles.toolbarStart}>
        <SegmentedControl options={options.views} value={filters.view} onChange={model.setView} ariaLabel={L.view} />
        {chatsView ? (
          <div className={styles.tabsScroller}>
            <PillTabs tabs={options.statuses} selected={filters.status} onChange={pickStatus} label={L.status} />
          </div>
        ) : null}
      </div>
      <div className={styles.toolbarEnd}>
        {chatsView ? (
          <>
            <FilterMenu
              options={options.projects}
              value={filters.project}
              onChange={model.setProject}
              label={L.project}
              icon="project"
              active={filters.project !== ALL_PROJECTS_KEY}
              redact
            />
            <FilterMenu options={options.ranges} value={model.range} onChange={model.setRange} label={L.range} active={model.range !== "recent"} />
            <FilterMenu options={options.groupings} value={filters.grouping} onChange={model.setGrouping} label={L.groupBy} prefix={L.groupBy} />
          </>
        ) : null}
        <SearchField
          inputRef={searchRef}
          value={filters.query}
          onChange={model.setQuery}
          onStop={blurSearch}
          placeholder={L.search}
          className={styles.search}
        />
        <Presence show={model.filtered} as="span" className={styles.clear}>
          <ActionButton size="sm" variant="flat" icon="close" label={L.clear} onClick={model.clearFilters} />
        </Presence>
      </div>
    </div>
  );
}
