import { useMemo } from "react";

import { useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { frameworkIcon } from "@/features/sandbox/utils/icons";

import type { ComposerOption } from "../utils/options";

export function useProjectOptions(): ComposerOption[] {
  const projects = useProjects();
  return useMemo(
    () => (projects.data ?? []).map((project) => ({ id: project.id, label: project.name, icon: frameworkIcon(project.framework) })),
    [projects.data],
  );
}
