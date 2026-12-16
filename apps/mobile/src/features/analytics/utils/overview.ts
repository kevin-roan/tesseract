import { homeStats, type HomeStatInput } from "@/features/home/utils/stats";

import { ANALYTICS_COPY } from "./content";
import type { Kpi } from "./view-model";

export const todayKpis = (input: HomeStatInput): Kpi[] =>
  homeStats(input).map(({ id, label, value, unit }) => ({ id, label, value, caption: unit ?? ANALYTICS_COPY.today }));
