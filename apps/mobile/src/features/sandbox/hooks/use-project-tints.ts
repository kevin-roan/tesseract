import { useMemo } from "react";

import { assignProjectTints } from "@/theme";

import { useProjects } from "./use-sandbox-queries";

export function useProjectTints(): ReadonlyMap<string, number> {
  const projects = useProjects();
  return useMemo(() => assignProjectTints((projects.data ?? []).map(({ id }) => id)), [projects.data]);
}
