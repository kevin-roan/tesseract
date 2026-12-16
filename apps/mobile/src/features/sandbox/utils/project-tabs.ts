import type { PillTab } from "@/components/ui/pill-tabs";

import { PROJECT_COPY } from "./project-content";

export type ProjectTab = keyof typeof PROJECT_COPY.tabs;

const TABS: readonly ProjectTab[] = ["overview", "chats", "issues", "run", "builds", "git", "files", "sync"];

export function projectTabs(onHost: boolean): PillTab<ProjectTab>[] {
  return TABS.filter((tab) => tab !== "sync" || !onHost).map((value) => ({ value, label: PROJECT_COPY.tabs[value] }));
}
