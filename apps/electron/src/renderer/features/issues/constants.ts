import type { IconName } from "../../theme/icons";
import type { AssigneeFilter, AssigneeValue } from "./types";

export const ALL_PROJECTS_CHOICE = "~all";
export const NO_PROJECT_CHOICE = "~none";
export const NEW_PERSON_CHOICE = "~person";
export const PERSON_CHOICE_PREFIX = "person:";

export const ASSIGNEE_FILTERS: readonly AssigneeFilter[] = ["all", "claude", "me", "people"];
export const ASSIGNEE_FILTER_ICONS: Record<AssigneeFilter, IconName> = { all: "issues", claude: "agents", me: "assignee", people: "team" };

export const UNASSIGNED: AssigneeValue = { assignee: null, name: null };

export const ALL_ISSUES_QUERY_KEY = ["issues", "~all"] as const;
export const ISSUES_PAGE_ICON: IconName = "board";
