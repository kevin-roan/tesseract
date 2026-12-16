import { useMemo } from "react";
import type { Framework } from "@tesseract/protocol";

import { useProjects } from "./use-sandbox-queries";

export function useProjectFrameworks(): ReadonlyMap<string, Framework> {
  const projects = useProjects();
  return useMemo(() => new Map((projects.data ?? []).map(({ id, framework }) => [id, framework])), [projects.data]);
}
