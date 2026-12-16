import type { PillTab } from "@/components/ui/pill-tabs";

import type { ActiveWork, ProjectCardModel } from "../types";

export type ProjectsFilter = "all" | "active" | "idle" | "sites";

const PROJECT_FILTERS = ["all", "active", "idle"] as const;

export const PROJECTS_TAB_COPY = {
  add: "New project",
  files: "Shared files",
  running: "Running",
  processes: "Processes",
  more: (title: string) => `Actions for ${title}`,
  askClaude: (title: string) => `Ask about ${title}`,
  confidential: "Confidential",
  dirty: "Uncommitted changes",
  empty: {
    all: "No projects yet",
    active: "No active projects",
    idle: "No idle projects",
    sites: "No websites running",
  } satisfies Record<ProjectsFilter, string>,
  filters: { all: "All", active: "Active", idle: "Idle", sites: "Websites" } satisfies Record<ProjectsFilter, string>,
} as const;

export type ProjectListItem = ProjectCardModel & { active: boolean };

export function withActivity(cards: readonly ProjectCardModel[], work: ActiveWork): ProjectListItem[] {
  const busy = new Set([...work.processes, ...work.builds, ...work.runs].map(({ projectId }) => projectId));
  return cards.map((card) => ({ ...card, active: busy.has(card.id) }));
}

export function filterProjects(items: readonly ProjectListItem[], filter: ProjectsFilter): ProjectListItem[] {
  return items.filter((item) => filter === "all" || item.active === (filter === "active"));
}

export function projectFilters(items: readonly ProjectListItem[], siteCount = 0): PillTab<ProjectsFilter>[] {
  const filters: PillTab<ProjectsFilter>[] = PROJECT_FILTERS.map((value) => ({
    value,
    label: PROJECTS_TAB_COPY.filters[value],
    count: filterProjects(items, value).length,
  }));
  return siteCount > 0 ? [...filters, { value: "sites", label: PROJECTS_TAB_COPY.filters.sites, count: siteCount }] : filters;
}
