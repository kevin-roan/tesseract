import type { ChipOption } from "../../components/Chip";
import { ASSIGNEE_FILTER_ICONS, ASSIGNEE_FILTERS } from "./constants";
import { ASSIGNEE_FILTER_LABELS } from "./labels";
import type { AssigneeFilter } from "./types";

export const ASSIGNEE_FILTER_CHOICES: readonly ChipOption<AssigneeFilter>[] = ASSIGNEE_FILTERS.map((id) => ({
  id,
  label: ASSIGNEE_FILTER_LABELS[id],
  icon: ASSIGNEE_FILTER_ICONS[id],
}));
