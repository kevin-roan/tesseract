import { CHAT_RANGES, type ChatRange } from "@tesseract/protocol";
import { useMemo } from "react";
import { Icon } from "../../../components/Icon";
import type { PillTab } from "../../../components/PillTabs";
import type { SegmentOption } from "../../../components/SegmentedControl";
import { ALL_PROJECTS_KEY } from "../../../features/agents/constants";
import type { ChatGrouping, ChatView, OverviewChatsModel } from "../../../features/overview/chats-types";
import { CHATS_LABELS as L } from "../../../features/overview/labels";
import { GROUPING_ICONS, VIEW_ICONS } from "./constants";
import type { FilterMenuOption } from "./FilterMenu";
import { ProjectMark } from "./ProjectChip";
import styles from "./Chats.module.css";

const RANGES: FilterMenuOption<ChatRange>[] = CHAT_RANGES.map((range) => ({ id: range, label: L.ranges[range] }));

export function useChatsToolbar(model: OverviewChatsModel) {
  const { viewOptions, statusOptions, groupingOptions, projectOptions } = model;
  const views = useMemo<SegmentOption<ChatView>[]>(
    () => viewOptions.map((option) => ({ id: option.id, label: option.label, icon: option.icon ?? VIEW_ICONS[option.id] })),
    [viewOptions],
  );
  const statuses = useMemo<PillTab[]>(
    () => statusOptions.map((option) => ({ id: option.id, label: option.label, count: option.count })),
    [statusOptions],
  );
  const groupings = useMemo<FilterMenuOption<ChatGrouping>[]>(
    () =>
      groupingOptions.map((option) => ({
        id: option.id,
        label: option.label,
        leading: <Icon name={option.icon ?? GROUPING_ICONS[option.id]} className={styles.menuIcon} />,
      })),
    [groupingOptions],
  );
  const projects = useMemo<FilterMenuOption[]>(() => {
    const choices = projectOptions.map((option) => ({
      id: option.id,
      label: option.label,
      count: option.count,
      leading: option.project ? <ProjectMark project={option.project} /> : <Icon name="views" className={styles.menuIcon} />,
    }));
    if (choices.some((choice) => choice.id === ALL_PROJECTS_KEY)) return choices;
    return [{ id: ALL_PROJECTS_KEY, label: L.allProjects, leading: <Icon name="views" className={styles.menuIcon} /> }, ...choices];
  }, [projectOptions]);
  return { views, statuses, groupings, projects, ranges: RANGES };
}
