import type { TerminalInfo } from "@tesseract/protocol";

import type { PillTab } from "@/components/ui/pill-tabs";

import { TERMINALS_COPY } from "./content";

export const ALL_TERMINALS = "*";
const WITHOUT_PROJECT = "-";

const filterOf = ({ projectId }: TerminalInfo): string => projectId ?? WITHOUT_PROJECT;

/** "All" plus one pill per project that has sessions; a single group needs no filter. */
export function terminalFilters(terminals: readonly TerminalInfo[], projectName: (id: string | null) => string | null): PillTab<string>[] {
  const counts = new Map<string, number>();
  for (const terminal of terminals) counts.set(filterOf(terminal), (counts.get(filterOf(terminal)) ?? 0) + 1);
  if (counts.size < 2) return [];
  return [
    { value: ALL_TERMINALS, label: TERMINALS_COPY.all, count: terminals.length },
    ...[...counts].map(([value, count]) => ({
      value,
      label: value === WITHOUT_PROJECT ? TERMINALS_COPY.noProject : (projectName(value) ?? value),
      count,
    })),
  ];
}

export const filterTerminals = (terminals: readonly TerminalInfo[], filter: string): TerminalInfo[] =>
  terminals.filter((terminal) => filter === ALL_TERMINALS || filterOf(terminal) === filter);

/** The project a new session opens in while a project filter is on. */
export const launchFilter = (filter: string): string | undefined =>
  filter === ALL_TERMINALS || filter === WITHOUT_PROJECT ? undefined : filter;
